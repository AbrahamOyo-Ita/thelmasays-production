-- ENG-103: create production quote orders through the shared Phase A booking creation function.
create or replace function ops.fn_create_booking(p_enquiry uuid,p_idempotency_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; v_id uuid; v_area text; v_slug text; v_hold ops.resource_reservations;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED','An idempotency key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:booking:'||p_idempotency_key::text,0));
  select id into v_id from ops.bookings where idempotency_key=p_idempotency_key;
  if v_id is not null then
    if not exists(select 1 from ops.bookings where id=v_id and enquiry_id=p_enquiry) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This key belongs to another booking.');
    end if;
    return v_id;
  end if;
  select * into e from crm.enquiries where id=p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND','Enquiry not found.'); end if;
  perform core.require_permission('booking.write',e.business_unit_id);
  select id into v_id from ops.bookings where enquiry_id=e.id;
  if v_id is not null then return v_id; end if;
  select slug into v_slug from core.business_units where id=e.business_unit_id;
  if v_slug='crystal-clean' then
    v_area:=nullif(e.details->>'area','');
    insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,out_of_area,idempotency_key,created_by)
    values(e.reference,'cleaning',e.id,e.business_unit_id,e.customer_id,
      v_area is not null and not exists(select 1 from ops.service_areas a where a.business_unit_id=e.business_unit_id
        and a.active and lower(a.area)=lower(v_area)),p_idempotency_key,auth.uid()) returning id into v_id;
  elsif v_slug in ('compere','speaking') then
    select * into v_hold from ops.resource_reservations where enquiry_id=e.id and kind::text=v_slug
      and status='held' and expires_at>now() for update;
    if v_hold.id is null then perform core.raise_error('RESERVATION_EXPIRED','Place an active engagement hold before quoting.'); end if;
    insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,
      scheduled_start_at,scheduled_end_at,idempotency_key,created_by)
    values(e.reference,'engagement',e.id,e.business_unit_id,e.customer_id,
      v_hold.starts_at,v_hold.ends_at,p_idempotency_key,auth.uid()) returning id into v_id;
    update ops.resource_reservations set booking_id=v_id where id=v_hold.id;
  elsif v_slug='productions' then
    if not exists(select 1 from ops.production_briefs where enquiry_id=e.id) then
      perform core.raise_error('VALIDATION_FAILED','Complete the production brief before quoting.');
    end if;
    insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,idempotency_key,created_by)
      values(e.reference,'production',e.id,e.business_unit_id,e.customer_id,p_idempotency_key,auth.uid()) returning id into v_id;
  else
    perform core.raise_error('VALIDATION_FAILED','This booking source is not available yet.');
  end if;
  insert into ops.booking_status_history(booking_id,to_status,actor_id) values(v_id,'submitted',auth.uid());
  perform core.fn_emit_event('booking.submitted','booking',v_id,e.business_unit_id,
    jsonb_build_object('reference',e.reference,'enquiry_id',e.id));
  return v_id;
end $$;
