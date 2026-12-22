-- An inviter without staff.manage may add only unit-scoped, non-sensitive staff.
-- Enforce this in Postgres, not only in the Settings form.
create or replace function core.fn_create_invite(p_email text, p_role_key text, p_units uuid[], p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_role core.roles;
  v_id uuid;
  v_unit uuid;
  v_can_manage boolean := core.auth_has_permission('staff.manage');
begin
  if nullif(trim(p_email), '') is null or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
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
  if not v_can_manage and v_role.key not in ('unit_manager', 'field_staff', 'trainer', 'events_manager', 'checkin_staff', 'content_editor') then
    perform core.raise_error('FORBIDDEN', 'You cannot invite someone to that role.');
  end if;
  insert into core.staff_invites (email, role_id, business_unit_ids, token_hash, invited_by)
  values (lower(trim(p_email)), v_role.id, p_units, p_token_hash, auth.uid()) returning id into v_id;
  perform audit.fn_log('staff.invited', 'invite', v_id, null, jsonb_build_object('role', p_role_key));
  return v_id;
end $$;
