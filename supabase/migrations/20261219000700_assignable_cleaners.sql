-- Staff eligible for cleaning assignments have booking.work, not necessarily CRM read.
create or replace function ops.fn_assignable_cleaners(p_unit uuid)
returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, coalesce(p.full_name, 'Team member')
  from core.staff_memberships m join core.role_permissions rp on rp.role_id = m.role_id
  join core.profiles p on p.id = m.user_id
  where rp.permission_key = 'booking.work'
    and (m.business_unit_id is null or m.business_unit_id = p_unit)
    and core.auth_has_permission('booking.assign', p_unit)
  order by 2
$$;
revoke execute on function ops.fn_assignable_cleaners(uuid) from public;
grant execute on function ops.fn_assignable_cleaners(uuid) to authenticated, service_role;
