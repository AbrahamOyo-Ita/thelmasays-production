-- Staff names for the admin (owner column, note authors, assignment picker). Profiles RLS hides other
-- staff's profiles, so these definer functions return only id and name, and only to staff.

create or replace function core.fn_staff_names(p_ids uuid[]) returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.full_name, 'Team member')
  from core.profiles p
  where p.id = any (p_ids)
    and core.auth_is_staff()
    and exists (select 1 from core.staff_memberships m where m.user_id = p.id)
$$;

-- People who can own an enquiry in this unit. Only callers who can work enquiries there may list them.
create or replace function crm.fn_assignable_staff(p_unit uuid) returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, coalesce(p.full_name, 'Team member')
  from core.staff_memberships m
  join core.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'crm.enquiry.read'
  join core.profiles p on p.id = m.user_id
  where (m.business_unit_id is null or m.business_unit_id = p_unit)
    and core.auth_has_permission('crm.enquiry.write', p_unit)
  order by 2
$$;

revoke execute on function core.fn_staff_names(uuid[]), crm.fn_assignable_staff(uuid) from public;
grant execute on function core.fn_staff_names(uuid[]), crm.fn_assignable_staff(uuid) to authenticated, service_role;
