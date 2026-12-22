-- FND-AUTH-06: break-glass access. A general manager or technical admin who must act in a business they are not
-- assigned to (a manager is ill, a customer is waiting) opens 1 hour of that business's manager permissions.
-- It needs a reason and two-step sign-in, cannot be extended, never includes sensitive keys (FND-AUTH-04:
-- no finance, private notes or candidate data) and alerts the owner at Critical priority.

insert into core.permissions (key, description, sensitive) values
  ('access.break_glass', 'Open 1 hour of emergency access to a business', false),
  ('access.break_glass.alert', 'Be alerted when emergency access is used', false);
insert into core.role_permissions (role_id, permission_key)
select r.id, k from core.roles r cross join (values ('access.break_glass'), ('access.break_glass.alert')) v(k) where r.key = 'owner'
union all
select r.id, 'access.break_glass' from core.roles r where r.key in ('general_manager', 'tech_admin');

create table core.break_glass_grants (
  id uuid primary key default core.uuid_v7(),
  user_id uuid not null references auth.users (id) on delete cascade,
  business_unit_id uuid not null references core.business_units (id) on delete cascade,
  -- Permissions come from this role, minus anything sensitive.
  role_id uuid not null references core.roles (id),
  reason text not null check (char_length(btrim(reason)) between 10 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  ended_by uuid references auth.users (id),
  check (expires_at = created_at + interval '1 hour'),
  check (ended_at is null or ended_at >= created_at)
);
create index break_glass_active_idx on core.break_glass_grants (user_id, business_unit_id) where ended_at is null;
create index break_glass_recent_idx on core.break_glass_grants (created_at desc);

alter table core.break_glass_grants enable row level security;
-- Holders see their own; the owner (alert permission) and audit readers see all. Writes only through functions.
create policy break_glass_read on core.break_glass_grants for select to authenticated
  using (user_id = auth.uid() or core.auth_has_permission('access.break_glass.alert') or core.auth_has_permission('audit.read'));
grant select on core.break_glass_grants to authenticated;

-- The permission check now also honours a live grant: same unit, not expired, not ended, never sensitive.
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
  ) or (p_unit is not null and exists (
    select 1
    from core.break_glass_grants g
    join core.role_permissions rp on rp.role_id = g.role_id
    join core.permissions p on p.key = rp.permission_key
    where g.user_id = auth.uid()
      and g.business_unit_id = p_unit
      and g.ended_at is null and g.expires_at > now()
      and rp.permission_key = p_key
      and not p.sensitive
  ))
$$;

create or replace function core.fn_break_glass(p_unit uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_now timestamptz := now();
begin
  perform core.require_permission('access.break_glass');
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  if core.auth_aal() <> 'aal2' then perform core.raise_error('FORBIDDEN', 'Emergency access needs two-step sign-in.'); end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    perform core.raise_error('VALIDATION_FAILED', 'Say why you need access, in at least 10 characters.');
  end if;
  if not exists (select 1 from core.business_units where id = p_unit) then perform core.raise_error('NOT_FOUND', 'Business not found.'); end if;
  -- One at a time per business, so the hour can never be stretched by stacking grants.
  perform pg_advisory_xact_lock(hashtextextended('break_glass:' || auth.uid()::text || p_unit::text, 0));
  if exists (select 1 from core.break_glass_grants where user_id = auth.uid() and business_unit_id = p_unit and ended_at is null and expires_at > v_now) then
    perform core.raise_error('VALIDATION_FAILED', 'You already have emergency access to this business. It cannot be extended.');
  end if;
  insert into core.break_glass_grants (user_id, business_unit_id, role_id, reason, created_at, expires_at)
  values (auth.uid(), p_unit, (select id from core.roles where key = 'unit_manager'), btrim(p_reason), v_now, v_now + interval '1 hour')
  returning id into v_id;
  perform audit.fn_log('break_glass.started', 'break_glass_grant', v_id, p_unit, jsonb_build_object('reason', btrim(p_reason), 'expires_at', v_now + interval '1 hour'));
  perform core.fn_emit_event('break_glass.started', 'break_glass_grant', v_id, p_unit, jsonb_build_object('grant_id', v_id));
  return v_id;
end $$;

-- Ending early: the holder, or the owner.
create or replace function core.fn_end_break_glass(p_grant uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g core.break_glass_grants;
begin
  select * into g from core.break_glass_grants where id = p_grant for update;
  if not found or not (g.user_id = auth.uid() or core.auth_has_permission('access.break_glass.alert')) then
    perform core.raise_error('NOT_FOUND', 'Emergency access not found.');
  end if;
  if g.ended_at is not null or g.expires_at <= now() then return; end if;
  update core.break_glass_grants set ended_at = now(), ended_by = auth.uid() where id = g.id;
  perform audit.fn_log('break_glass.ended', 'break_glass_grant', g.id, g.business_unit_id, '{}');
  perform core.fn_emit_event('break_glass.ended', 'break_glass_grant', g.id, g.business_unit_id, jsonb_build_object('grant_id', g.id));
end $$;

revoke execute on function core.fn_break_glass(uuid, text), core.fn_end_break_glass(uuid) from public;
grant execute on function core.fn_break_glass(uuid, text), core.fn_end_break_glass(uuid) to authenticated;

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('break_glass.started', 'security', 'critical', 'permission', 'access.break_glass.alert', 'Emergency access opened. {unit}.',
   'Someone opened 1 hour of emergency access. Check the reason.', '/admin/settings/emergency-access');
