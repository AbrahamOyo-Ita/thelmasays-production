-- Staff invitations, part 2: one source of truth for invitable roles, supersede and revoke invites,
-- and never remove the last owner (FND-ID-04, FND-AUTH-02, FND-AUTH-05).

-- Roles a unit-level inviter (staff.invite without staff.manage) may offer. Replaces the list hard-coded in 0900.
alter table core.roles add column if not exists invitable_by_unit_staff boolean not null default false;
update core.roles set invitable_by_unit_staff = true
where key in ('unit_manager', 'field_staff', 'trainer', 'events_manager', 'checkin_staff', 'content_editor');

-- Inviters can always see the invitations they sent.
create policy invites_read_own on core.staff_invites for select to authenticated using (invited_by = auth.uid());

create or replace function core.fn_invitable_roles() returns table (key text, name text)
language sql stable security definer set search_path = '' as $$
  select r.key, r.name from core.roles r
  where core.auth_has_permission('staff.manage')
     or (r.invitable_by_unit_staff and exists (select 1 from core.auth_units_with('staff.invite')))
  order by r.name
$$;

create or replace function core.fn_create_invite(p_email text, p_role_key text, p_units uuid[], p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_role core.roles;
  v_id uuid;
  v_unit uuid;
  v_email text := lower(trim(p_email));
  v_can_manage boolean := core.auth_has_permission('staff.manage');
begin
  if nullif(v_email, '') is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    perform core.raise_error('VALIDATION_FAILED', 'Enter a valid email address.');
  end if;
  select * into v_role from core.roles where key = p_role_key;
  if v_role.id is null then perform core.raise_error('NOT_FOUND', 'Role not found.'); end if;
  if p_units is null then
    perform core.require_permission('staff.invite');
    if not v_can_manage then perform core.raise_error('FORBIDDEN', 'Only a staff manager can invite someone to every business.'); end if;
  else
    if cardinality(p_units) = 0 then perform core.raise_error('VALIDATION_FAILED', 'Choose a business.'); end if;
    foreach v_unit in array p_units loop
      perform core.require_permission('staff.invite', v_unit);
      if not exists (select 1 from core.business_units where id = v_unit and status = 'active') then
        perform core.raise_error('NOT_FOUND', 'Business not found.');
      end if;
    end loop;
  end if;
  if not v_can_manage and not v_role.invitable_by_unit_staff then
    perform core.raise_error('FORBIDDEN', 'You cannot invite someone to that role.');
  end if;
  -- One live link per person and role: a new invitation replaces any earlier pending one.
  update core.staff_invites set revoked_at = now()
  where email = v_email and role_id = v_role.id and accepted_at is null and revoked_at is null;
  insert into core.staff_invites (email, role_id, business_unit_ids, token_hash, invited_by)
  values (v_email, v_role.id, p_units, p_token_hash, auth.uid()) returning id into v_id;
  perform audit.fn_log('staff.invited', 'invite', v_id, null, jsonb_build_object('role', p_role_key));
  return v_id;
end $$;

create or replace function core.fn_revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i core.staff_invites;
begin
  select * into i from core.staff_invites where id = p_invite for update;
  if i.id is null then perform core.raise_error('NOT_FOUND', 'Invitation not found.'); end if;
  if auth.uid() is not null and i.invited_by <> auth.uid() and not core.auth_has_permission('staff.manage') then
    perform core.raise_error('FORBIDDEN', 'Only the person who sent it or a staff manager can cancel this invitation.');
  end if;
  if i.accepted_at is not null then perform core.raise_error('VALIDATION_FAILED', 'This invitation was already accepted. Remove their access instead.'); end if;
  if i.revoked_at is not null then return; end if;
  update core.staff_invites set revoked_at = now() where id = i.id;
  perform audit.fn_log('staff.invite_revoked', 'invite', i.id, null, '{}');
end $$;

-- FND-AUTH-05 with a safety net: the organisation always keeps at least one owner.
create or replace function core.fn_revoke_membership(p_membership uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m core.staff_memberships;
  v_role text;
begin
  select * into m from core.staff_memberships where id = p_membership for update;
  if m.id is null then perform core.raise_error('NOT_FOUND', 'That access was already removed.'); end if;
  perform core.require_permission('staff.manage');
  select key into v_role from core.roles where id = m.role_id;
  if v_role = 'owner' then
    perform 1 from core.staff_memberships sm join core.roles r on r.id = sm.role_id where r.key = 'owner' for update of sm;
    if (select count(*) from core.staff_memberships sm join core.roles r on r.id = sm.role_id where r.key = 'owner') <= 1 then
      perform core.raise_error('VALIDATION_FAILED', 'Add another owner before removing this one.');
    end if;
  end if;
  delete from core.staff_memberships where id = p_membership;
  perform audit.fn_log('role.revoked', 'user', m.user_id, m.business_unit_id, jsonb_build_object('role', v_role));
end $$;

revoke execute on function core.fn_invitable_roles(), core.fn_revoke_invite(uuid) from public;
grant execute on function core.fn_invitable_roles(), core.fn_revoke_invite(uuid) to authenticated, service_role;
