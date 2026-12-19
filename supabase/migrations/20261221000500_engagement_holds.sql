-- ENG-003: managers can tentatively reserve an engagement and its travel buffers for 72 hours.
insert into core.role_permissions(role_id,permission_key)
select r.id,'calendar.manage' from core.roles r where r.key='unit_manager'
on conflict do nothing;

create or replace function ops.fn_hold_engagement(p_enquiry uuid,p_travel_before integer,
  p_travel_after integer,p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; request ops.engagement_requests; v_kind ops.reservation_kind;
  v_reservation uuid; v_existing uuid;
begin
  select * into e from crm.enquiries where id=p_enquiry for update;
  select * into request from ops.engagement_requests where enquiry_id=p_enquiry;
  if e.id is null or request.enquiry_id is null then perform core.raise_error('NOT_FOUND','Engagement request not found.'); end if;
  perform core.require_permission('calendar.manage',e.business_unit_id);
  if e.status not in ('new','in_progress','quoted') then
    perform core.raise_error('INVALID_TRANSITION','This request is no longer open.');
  end if;
  if p_travel_before not between 0 and 1440 or p_travel_after not between 0 and 1440 then
    perform core.raise_error('VALIDATION_FAILED','Check the travel buffers.');
  end if;
  select id into v_existing from ops.resource_reservations where enquiry_id=p_enquiry and status in ('held','confirmed');
  if v_existing is not null then
    if (select idempotency_key from ops.resource_reservations where id=v_existing) <> p_key then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This request already has a hold.');
    end if;
    return v_existing;
  end if;
  v_kind := (select slug::ops.reservation_kind from core.business_units where id=e.business_unit_id);
  v_reservation := ops.fn_hold_reservation((select id from ops.resources where key='thelma'),
    e.business_unit_id,v_kind,request.starts_at,request.ends_at,p_travel_before,p_travel_after,4320,p_key);
  if exists (select 1 from ops.resource_reservations where id=v_reservation and enquiry_id is not null and enquiry_id<>p_enquiry) then
    perform core.raise_error('IDEMPOTENCY_CONFLICT','This request key belongs to another engagement.');
  end if;
  update ops.resource_reservations set enquiry_id=p_enquiry,
    booking_id=(select id from ops.bookings where enquiry_id=p_enquiry) where id=v_reservation;
  perform core.fn_emit_event('engagement.held','enquiry',p_enquiry,e.business_unit_id,
    jsonb_build_object('reservation_id',v_reservation));
  return v_reservation;
end $$;
revoke execute on function ops.fn_hold_engagement(uuid,integer,integer,uuid) from public;
grant execute on function ops.fn_hold_engagement(uuid,integer,integer,uuid) to authenticated,service_role;
