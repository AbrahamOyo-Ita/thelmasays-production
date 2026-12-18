-- Identity, business units, roles and permissions. FND-ID-04, FND-AUTH-01..05.
-- Access = role permissions x business-unit assignment. Exact keys only: no wildcards, so sensitive
-- keys are never implied by another role (FND-AUTH-04). Permissions are read from the database on every
-- request, so a revoke applies on the next query (FND-AUTH-05).

create table core.organisations (
  id uuid primary key default core.uuid_v7(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table core.business_units (
  id uuid primary key default core.uuid_v7(),
  organisation_id uuid not null references core.organisations (id),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  kind text not null check (kind in ('content', 'service', 'recruitment', 'community', 'events')),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  reference_prefix text not null check (reference_prefix ~ '^[A-Z]{2,3}$'),
  sla_minutes int not null default 120 check (sla_minutes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger business_units_updated before update on core.business_units for each row execute function core.tg_set_updated_at();

create table core.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) between 1 and 120),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on core.profiles for each row execute function core.tg_set_updated_at();

create or replace function core.tg_create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into core.profiles (id, full_name)
  values (new.id, nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 120), ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function core.tg_create_profile();

create table core.permissions (
  key text primary key check (key ~ '^[a-z_]+(\.[a-z_]+)+$'),
  description text not null,
  sensitive boolean not null default false
);

create table core.roles (
  id uuid primary key default core.uuid_v7(),
  key text not null unique check (key ~ '^[a-z_]+$'),
  name text not null,
  is_system boolean not null default false,
  may_hold_sensitive boolean not null default true,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger roles_updated before update on core.roles for each row execute function core.tg_set_updated_at();

create table core.role_permissions (
  role_id uuid not null references core.roles (id) on delete cascade,
  permission_key text not null references core.permissions (key),
  primary key (role_id, permission_key)
);

-- FND-AUTH-04: roles flagged may_hold_sensitive = false (managers, technical admin) can never carry
-- finance.*, coaching.private_notes.* or recruitment.candidate.*.
create or replace function core.tg_guard_sensitive_permission() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from core.permissions p where p.key = new.permission_key and p.sensitive)
     and exists (select 1 from core.roles r where r.id = new.role_id and not r.may_hold_sensitive) then
    raise exception using message = 'SENSITIVE_PERMISSION_NOT_ALLOWED', errcode = '42501';
  end if;
  return new;
end $$;
create trigger role_permissions_guard before insert or update on core.role_permissions
  for each row execute function core.tg_guard_sensitive_permission();

create table core.staff_memberships (
  id uuid primary key default core.uuid_v7(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role_id uuid not null references core.roles (id) on delete cascade,
  business_unit_id uuid references core.business_units (id) on delete cascade, -- null = every unit
  granted_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, role_id, business_unit_id)
);
create index staff_memberships_user_idx on core.staff_memberships (user_id);

create table core.staff_invites (
  id uuid primary key default core.uuid_v7(),
  email text not null check (email = lower(trim(email)) and email like '%@%'),
  role_id uuid not null references core.roles (id),
  business_unit_ids uuid[],                         -- null = every unit
  token_hash bytea not null unique,                 -- sha256 of the emailed token; the token itself is never stored
  invited_by uuid not null references auth.users (id),
  expires_at timestamptz not null default now() + interval '72 hours',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers

create or replace function core.auth_aal() returns text
language sql stable set search_path = '' as $$ select coalesce(auth.jwt() ->> 'aal', 'aal1') $$;

-- FND-AUTH-01/03: does the caller hold permission p_key in unit p_unit?
-- p_unit null asks for a global grant (membership with no unit). Sensitive keys also need MFA (FND-ID-05).
create or replace function core.auth_has_permission(p_key text, p_unit uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from core.staff_memberships m
    join core.role_permissions rp on rp.role_id = m.role_id
    join core.permissions p on p.key = rp.permission_key
    where m.user_id = auth.uid()
      and rp.permission_key = p_key
      and (m.business_unit_id is null or (p_unit is not null and m.business_unit_id = p_unit))
      and (not p.sensitive or core.auth_aal() = 'aal2')
  )
$$;

-- Units where the caller holds p_key (for list queries and filters).
create or replace function core.auth_units_with(p_key text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u.id from core.business_units u
  where core.auth_has_permission(p_key, u.id)
$$;

create or replace function core.auth_is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from core.staff_memberships where user_id = auth.uid())
$$;

grant execute on function core.auth_aal(), core.auth_has_permission(text, uuid), core.auth_units_with(text), core.auth_is_staff()
  to authenticated, service_role;

create or replace function core.require_permission(p_key text, p_unit uuid default null) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    -- No user: only trusted server roles reach security definer functions that call this.
    return;
  end if;
  if not core.auth_has_permission(p_key, p_unit) then
    perform core.raise_error('FORBIDDEN', 'You do not have permission to do that.');
  end if;
end $$;
grant execute on function core.require_permission(text, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- role management (FND-AUTH-02)

create or replace function core.fn_create_role(p_key text, p_name text, p_permissions text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_missing text;
begin
  perform core.require_permission('roles.manage');
  if auth.uid() is not null then
    -- A custom role cannot hold a key the creator does not hold globally.
    select k into v_missing from unnest(p_permissions) k where not core.auth_has_permission(k) limit 1;
    if v_missing is not null then
      perform core.raise_error('FORBIDDEN', 'You cannot grant a permission you do not hold: ' || v_missing);
    end if;
  end if;
  insert into core.roles (key, name, is_system, may_hold_sensitive, created_by)
  values (p_key, p_name, false, true, auth.uid()) returning id into v_id;
  insert into core.role_permissions (role_id, permission_key) select v_id, unnest(p_permissions);
  perform audit.fn_log('role.created', 'role', v_id, null, jsonb_build_object('key', p_key, 'permissions', p_permissions));
  return v_id;
end $$;

create or replace function core.fn_grant_membership(p_user uuid, p_role_key text, p_unit uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_role uuid;
  v_id uuid;
begin
  perform core.require_permission('staff.manage');
  select id into v_role from core.roles where key = p_role_key;
  if v_role is null then perform core.raise_error('NOT_FOUND', 'Role not found.'); end if;
  insert into core.staff_memberships (user_id, role_id, business_unit_id, granted_by)
  values (p_user, v_role, p_unit, auth.uid())
  on conflict (user_id, role_id, business_unit_id) do update set granted_by = excluded.granted_by
  returning id into v_id;
  perform audit.fn_log('role.granted', 'user', p_user, p_unit, jsonb_build_object('role', p_role_key));
  return v_id;
end $$;

create or replace function core.fn_revoke_membership(p_membership uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m core.staff_memberships;
begin
  select * into m from core.staff_memberships where id = p_membership for update;
  if m.id is null then perform core.raise_error('NOT_FOUND'); end if;
  perform core.require_permission('staff.manage');
  delete from core.staff_memberships where id = p_membership;
  perform audit.fn_log('role.revoked', 'user', m.user_id, m.business_unit_id,
                       jsonb_build_object('role', (select key from core.roles where id = m.role_id)));
end $$;

-- ---------------------------------------------------------------- invitations (FND-ID-04)

create or replace function core.fn_create_invite(p_email text, p_role_key text, p_units uuid[], p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_role uuid;
  v_id uuid;
  v_unit uuid;
begin
  if p_units is null then
    perform core.require_permission('staff.invite');
  else
    foreach v_unit in array p_units loop
      perform core.require_permission('staff.invite', v_unit);
    end loop;
  end if;
  select id into v_role from core.roles where key = p_role_key;
  if v_role is null then perform core.raise_error('NOT_FOUND', 'Role not found.'); end if;
  insert into core.staff_invites (email, role_id, business_unit_ids, token_hash, invited_by)
  values (lower(trim(p_email)), v_role, p_units, p_token_hash, auth.uid())
  returning id into v_id;
  perform audit.fn_log('staff.invited', 'invite', v_id, null, jsonb_build_object('role', p_role_key));
  return v_id;
end $$;

create or replace function core.fn_accept_invite(p_token_hash bytea) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i core.staff_invites;
  v_email text := lower(auth.jwt() ->> 'email');
  v_unit uuid;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  select * into i from core.staff_invites where token_hash = p_token_hash for update;
  if i.id is null or i.revoked_at is not null then perform core.raise_error('INVITE_INVALID', 'This invitation is not valid.'); end if;
  if i.accepted_at is not null then perform core.raise_error('INVITE_USED', 'This invitation has already been used.'); end if;
  if i.expires_at < now() then perform core.raise_error('INVITE_EXPIRED', 'This invitation has expired. Ask for a new one.'); end if;
  if v_email is distinct from i.email then
    perform core.raise_error('INVITE_EMAIL_MISMATCH', 'Sign in with the email address the invitation was sent to.');
  end if;
  if i.business_unit_ids is null then
    insert into core.staff_memberships (user_id, role_id, business_unit_id, granted_by)
    values (auth.uid(), i.role_id, null, i.invited_by) on conflict do nothing;
  else
    foreach v_unit in array i.business_unit_ids loop
      insert into core.staff_memberships (user_id, role_id, business_unit_id, granted_by)
      values (auth.uid(), i.role_id, v_unit, i.invited_by) on conflict do nothing;
    end loop;
  end if;
  update core.staff_invites set accepted_at = now(), accepted_by = auth.uid() where id = i.id;
  perform audit.fn_log('staff.invite_accepted', 'invite', i.id, null, '{}');
end $$;

revoke execute on function core.fn_create_role(text, text, text[]), core.fn_grant_membership(uuid, text, uuid),
  core.fn_revoke_membership(uuid), core.fn_create_invite(text, text, uuid[], bytea), core.fn_accept_invite(bytea) from public;
grant execute on function core.fn_create_role(text, text, text[]), core.fn_grant_membership(uuid, text, uuid),
  core.fn_revoke_membership(uuid), core.fn_create_invite(text, text, uuid[], bytea), core.fn_accept_invite(bytea)
  to authenticated, service_role;

-- ---------------------------------------------------------------- RLS

alter table core.organisations enable row level security;
alter table core.business_units enable row level security;
alter table core.profiles enable row level security;
alter table core.permissions enable row level security;
alter table core.roles enable row level security;
alter table core.role_permissions enable row level security;
alter table core.staff_memberships enable row level security;
alter table core.staff_invites enable row level security;

revoke all on core.organisations, core.business_units, core.profiles, core.permissions, core.roles,
  core.role_permissions, core.staff_memberships, core.staff_invites from public, anon, authenticated;

grant select on core.business_units to anon, authenticated;
grant select on core.organisations, core.permissions, core.roles, core.role_permissions to authenticated;
grant select on core.profiles, core.staff_memberships, core.staff_invites to authenticated;
grant update (full_name, phone_e164) on core.profiles to authenticated;
grant all on core.organisations, core.business_units, core.profiles, core.permissions, core.roles,
  core.role_permissions, core.staff_memberships, core.staff_invites to service_role;

create policy units_public_read on core.business_units for select to anon using (status = 'active');
create policy units_staff_read on core.business_units for select to authenticated using (true);
create policy orgs_read on core.organisations for select to authenticated using (true);
create policy permissions_read on core.permissions for select to authenticated using (true);
create policy roles_read on core.roles for select to authenticated using (true);
create policy role_permissions_read on core.role_permissions for select to authenticated using (true);

create policy profiles_own_read on core.profiles for select to authenticated
  using (id = auth.uid() or core.auth_has_permission('staff.manage'));
create policy profiles_own_update on core.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy memberships_read on core.staff_memberships for select to authenticated
  using (user_id = auth.uid() or core.auth_has_permission('staff.manage'));
create policy invites_read on core.staff_invites for select to authenticated
  using (core.auth_has_permission('staff.invite'));

-- Audit log read access (FND-AUD-03) now that the helper exists.
create policy audit_read on audit.log for select to authenticated using (core.auth_has_permission('audit.read'));

-- ---------------------------------------------------------------- seed data

insert into core.organisations (name) values ('ThelmaSays');

insert into core.business_units (organisation_id, slug, name, kind, status, reference_prefix, sla_minutes)
select o.id, u.slug, u.name, u.kind, 'active', u.prefix, u.sla
from core.organisations o,
(values
  ('crystal-clean', 'Crystal Clean', 'service', 'CC', 120),
  ('coaching', 'Coaching', 'service', 'CO', 240),
  ('speaking', 'Speaking', 'service', 'EN', 240),
  ('compere', 'Compere', 'service', 'EN', 240),
  ('productions', 'Productions', 'service', 'PR', 480),
  ('recruitment', 'Recruitment Academy', 'recruitment', 'RQ', 480),
  ('training', 'Training', 'service', 'TR', 480),
  ('herhaven', 'HerHaven', 'community', 'HH', 1440),
  ('conference', 'HerHaven Conference', 'events', 'TK', 1440)
) as u(slug, name, kind, prefix, sla);

insert into core.permissions (key, description, sensitive) values
  ('crm.customer.read', 'Read customer records', false),
  ('crm.customer.write', 'Edit customer records', false),
  ('crm.enquiry.read', 'Read enquiries', false),
  ('crm.enquiry.write', 'Assign and move enquiries', false),
  ('crm.note.read', 'Read unit notes', false),
  ('crm.note.write', 'Write unit notes', false),
  ('crm.merge', 'Review and merge duplicate customers', false),
  ('booking.read', 'Read bookings', false),
  ('booking.write', 'Change bookings', false),
  ('booking.assign', 'Assign staff to bookings', false),
  ('booking.work', 'Start and complete assigned jobs', false),
  ('quote.write', 'Draft and send quotes', false),
  ('quote.approve_high_value', 'Approve high-value quotes', false),
  ('calendar.manage', 'Manage the shared calendar', false),
  ('finance.read', 'Read invoices, payments and reports', true),
  ('finance.invoice.write', 'Create and void invoices', true),
  ('finance.refund.request', 'Request refunds', true),
  ('finance.refund.approve', 'Approve refunds', true),
  ('finance.offline.record', 'Record offline payments', true),
  ('finance.offline.approve', 'Approve offline payments', true),
  ('finance.export', 'Export financial data', true),
  ('coaching.private_notes.read', 'Read private coaching notes', true),
  ('coaching.private_notes.write', 'Write private coaching notes', true),
  ('recruitment.candidate.read', 'Read candidate profiles and CVs', true),
  ('recruitment.candidate.share', 'Share candidates with employers', true),
  ('recruitment.pipeline.write', 'Move applications through the pipeline', false),
  ('training.attendance.write', 'Record attendance', false),
  ('events.checkin', 'Scan tickets at the door', false),
  ('events.manage', 'Manage events, tickets and vendors', false),
  ('content.write', 'Draft site content', false),
  ('content.publish', 'Publish site content', false),
  ('staff.invite', 'Invite staff', false),
  ('staff.manage', 'Change staff roles', false),
  ('roles.manage', 'Create and edit roles', false),
  ('audit.read', 'Read the audit log', false),
  ('settings.manage', 'Change business settings', false),
  ('notifications.manage', 'Manage notification rules', false);

-- Draft of the blueprint's 14 roles (D-011, confirm with D9). Unit scope comes from the membership.
insert into core.roles (key, name, is_system, may_hold_sensitive) values
  ('owner', 'Owner', true, true),
  ('general_manager', 'General manager', true, false),
  ('unit_manager', 'Business unit manager', true, false),
  ('field_staff', 'Field staff', true, false),
  ('coach', 'Coach', true, true),
  ('recruitment_manager', 'Recruitment manager', true, true),
  ('recruiter', 'Recruiter', true, true),
  ('trainer', 'Trainer', true, false),
  ('events_manager', 'Events manager', true, false),
  ('checkin_staff', 'Check-in staff', true, false),
  ('finance_officer', 'Finance officer', true, true),
  ('content_editor', 'Content editor', true, false),
  ('publisher', 'Publisher', true, false),
  ('tech_admin', 'Technical admin', true, false);

insert into core.role_permissions (role_id, permission_key)
select r.id, p.key from core.roles r cross join core.permissions p where r.key = 'owner';

insert into core.role_permissions (role_id, permission_key)
select r.id, k.key from core.roles r
join (values
  ('general_manager', array['crm.customer.read','crm.customer.write','crm.enquiry.read','crm.enquiry.write','crm.note.read','crm.note.write','crm.merge','booking.read','booking.write','booking.assign','quote.write','calendar.manage','staff.invite','content.write']),
  ('unit_manager', array['crm.customer.read','crm.customer.write','crm.enquiry.read','crm.enquiry.write','crm.note.read','crm.note.write','booking.read','booking.write','booking.assign','quote.write']),
  ('field_staff', array['booking.work']),
  ('coach', array['crm.customer.read','crm.enquiry.read','crm.note.read','crm.note.write','booking.read','booking.work','coaching.private_notes.read','coaching.private_notes.write']),
  ('recruitment_manager', array['crm.customer.read','crm.customer.write','crm.enquiry.read','crm.enquiry.write','crm.note.read','crm.note.write','quote.write','recruitment.candidate.read','recruitment.candidate.share','recruitment.pipeline.write']),
  ('recruiter', array['crm.customer.read','crm.enquiry.read','crm.note.read','crm.note.write','recruitment.candidate.read','recruitment.pipeline.write']),
  ('trainer', array['booking.read','training.attendance.write']),
  ('events_manager', array['crm.customer.read','crm.enquiry.read','crm.enquiry.write','events.manage','events.checkin']),
  ('checkin_staff', array['events.checkin']),
  ('finance_officer', array['crm.customer.read','finance.read','finance.invoice.write','finance.refund.request','finance.refund.approve','finance.offline.record','finance.offline.approve','finance.export']),
  ('content_editor', array['content.write']),
  ('publisher', array['content.write','content.publish']),
  ('tech_admin', array['settings.manage','notifications.manage','audit.read'])
) as m(role_key, keys) on m.role_key = r.key
cross join lateral unnest(m.keys) as k(key);
