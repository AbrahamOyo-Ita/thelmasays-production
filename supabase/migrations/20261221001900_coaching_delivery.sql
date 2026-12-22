-- A no-show is terminal; this transition is only used by the coaching delivery function.
insert into ops.booking_transitions(from_status,to_status) values('confirmed','no_show') on conflict do nothing;
create or replace function ops.fn_finish_coaching_booking(p_booking uuid,p_no_show boolean) returns ops.booking_status
language plpgsql security definer set search_path = '' as $$
declare v_unit uuid; v_start timestamptz; v_status ops.booking_status;
begin
  select b.business_unit_id,b.scheduled_start_at,b.status into v_unit,v_start,v_status
    from ops.bookings b where b.id=p_booking and b.kind='coaching' for update;
  if v_unit is null then perform core.raise_error('NOT_FOUND','Coaching booking not found.'); end if;
  perform core.require_permission('booking.write',v_unit);
  if v_status <> 'confirmed' or v_start > now() then
    perform core.raise_error('INVALID_TRANSITION','Finish the session after its start time.');
  end if;
  return ops.fn_booking_transition(p_booking,case when p_no_show then 'no_show'::ops.booking_status
    else 'completed'::ops.booking_status end,case when p_no_show then 'Client did not attend' else 'Session delivered' end);
end $$;
revoke execute on function ops.fn_finish_coaching_booking(uuid,boolean) from public;
grant execute on function ops.fn_finish_coaching_booking(uuid,boolean) to authenticated,service_role;
