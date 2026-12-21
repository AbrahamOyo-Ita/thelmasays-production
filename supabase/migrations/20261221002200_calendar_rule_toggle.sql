create or replace function ops.fn_toggle_availability_rule(p_rule uuid,p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform core.require_permission('calendar.manage',null);
  update ops.availability_rules set active=p_active where id=p_rule;
  if not found then perform core.raise_error('NOT_FOUND','Availability rule not found.'); end if;
end $$;
revoke execute on function ops.fn_toggle_availability_rule(uuid,boolean) from public;
grant execute on function ops.fn_toggle_availability_rule(uuid,boolean) to authenticated;
