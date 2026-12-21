-- COA-008..010/012: extend the existing booking and payment paths for coaching.
insert into ops.booking_transitions values ('confirmed','completed') on conflict do nothing;

create table ops.coaching_booking_details (
  booking_id uuid primary key references ops.bookings(id),
  session_type_id uuid not null references ops.coaching_session_types(id),
  reservation_id uuid not null unique references ops.resource_reservations(id),
  meeting_link text check (meeting_link is null or (char_length(meeting_link) <= 500 and meeting_link ~ '^https://')),
  reminder_24_at timestamptz,
  reminder_1_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger coaching_booking_details_updated before update on ops.coaching_booking_details
  for each row execute function core.tg_set_updated_at();
alter table ops.coaching_booking_details enable row level security;
revoke all on ops.coaching_booking_details from public, anon, authenticated;
grant select on ops.coaching_booking_details to authenticated;
grant all on ops.coaching_booking_details to service_role;
create policy coaching_booking_details_read on ops.coaching_booking_details for select to authenticated using (
  exists (select 1 from ops.bookings b where b.id=booking_id and
    (core.auth_has_permission('booking.read',b.business_unit_id) or core.auth_is_owner_of_customer(b.customer_id))));

create table ops.coaching_resolution_tasks (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null unique references ops.bookings(id),
  reason text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table ops.coaching_resolution_tasks enable row level security;
revoke all on ops.coaching_resolution_tasks from public, anon, authenticated;
grant select on ops.coaching_resolution_tasks to authenticated;
grant all on ops.coaching_resolution_tasks to service_role;
create policy coaching_resolution_staff_read on ops.coaching_resolution_tasks for select to authenticated using (
  exists (select 1 from ops.bookings b where b.id=booking_id and core.auth_has_permission('booking.read',b.business_unit_id)));

create or replace function ops.fn_create_coaching_booking(p_enquiry uuid, p_session_type uuid,
  p_reservation uuid, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; s ops.coaching_session_types; r ops.resource_reservations;
  v_id uuid; v_order uuid; v_invoice uuid;
begin
  if p_key is null then perform core.raise_error('VALIDATION_FAILED','A request key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:booking:' || p_key::text, 0));
  select id into v_id from ops.bookings where idempotency_key=p_key;
  if v_id is not null then
    if not exists (select 1 from ops.coaching_booking_details d where d.booking_id=v_id
      and d.session_type_id=p_session_type and d.reservation_id=p_reservation)
      or not exists (select 1 from ops.bookings where id=v_id and enquiry_id=p_enquiry) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This request key belongs to another booking.');
    end if;
    return v_id;
  end if;
  select * into e from crm.enquiries where id=p_enquiry for update;
  select * into s from ops.coaching_session_types where id=p_session_type;
  select * into r from ops.resource_reservations where id=p_reservation for update;
  if e.id is null or s.id is null or r.id is null then perform core.raise_error('NOT_FOUND','Booking details not found.'); end if;
  perform core.require_permission('booking.write',e.business_unit_id);
  if (select slug from core.business_units where id=e.business_unit_id) <> 'coaching'
    or not s.active or s.enquiry_only or not s.fee_approved or s.fee_kobo is null
    or r.kind <> 'coaching' or r.business_unit_id <> e.business_unit_id
    or r.status <> 'held' or r.expires_at <= now() or r.booking_id is not null
    or r.ends_at <> r.starts_at + make_interval(mins => s.duration_minutes)
    or r.buffer_before_minutes <> s.buffer_before_minutes
    or r.buffer_after_minutes <> s.buffer_after_minutes
    or r.starts_at < now() + make_interval(mins => s.minimum_notice_minutes) then
    perform core.raise_error('VALIDATION_FAILED','That session or hold is no longer bookable.');
  end if;
  if exists (select 1 from ops.bookings where enquiry_id=e.id) then
    perform core.raise_error('IDEMPOTENCY_CONFLICT','This request already has a booking.');
  end if;
  insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,scheduled_start_at,
    scheduled_end_at,total_kobo,deposit_kobo,idempotency_key,created_by)
  values (e.reference,'coaching',e.id,e.business_unit_id,e.customer_id,r.starts_at,r.ends_at,
    s.fee_kobo,s.fee_kobo,p_key,auth.uid()) returning id into v_id;
  insert into ops.booking_status_history(booking_id,to_status,actor_id) values(v_id,'submitted',auth.uid());
  update ops.resource_reservations set booking_id=v_id where id=r.id;
  insert into ops.coaching_booking_details(booking_id,session_type_id,reservation_id,reminder_24_at,reminder_1_at)
    values(v_id,s.id,r.id,r.starts_at-interval '24 hours',r.starts_at-interval '1 hour');
  perform core.fn_emit_event('booking.submitted','booking',v_id,e.business_unit_id,
    jsonb_build_object('reference',e.reference,'enquiry_id',e.id));
  v_order := fin.fn_create_order(e.business_unit_id,e.customer_id,s.name,'booking',v_id);
  if s.fee_kobo > 0 then
    v_invoice := fin.fn_issue_invoice(v_order,'full',s.fee_kobo);
  end if;
  update ops.bookings set order_id=v_order,deposit_invoice_id=v_invoice where id=v_id;
  perform ops.fn_booking_transition(v_id,'under_review');
  perform ops.fn_booking_transition(v_id,'awaiting_payment');
  if s.fee_kobo=0 then perform ops.fn_try_confirm_booking(v_id); end if;
  return v_id;
end $$;

-- Called by the existing payment allocation trigger. Cleaning keeps its Phase A path.
create or replace function ops.fn_try_confirm_booking(p_booking uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare b ops.bookings; r ops.resource_reservations; v_paid bigint;
begin
  select * into b from ops.bookings where id=p_booking for update;
  if b.id is null or b.status <> 'awaiting_payment' or b.scheduled_start_at is null
    or b.deposit_kobo is null then return false; end if;
  if b.deposit_kobo > 0 then
    select coalesce(sum(a.amount_kobo) filter (where t.status='succeeded'),0)::bigint into v_paid
    from fin.payment_allocations a join fin.payment_transactions t on t.id=a.transaction_id
    where a.invoice_id=b.deposit_invoice_id;
    if v_paid < b.deposit_kobo then return false; end if;
  end if;
  if b.kind='coaching' then
    select r0.* into r from ops.resource_reservations r0
      join ops.coaching_booking_details d on d.reservation_id=r0.id where d.booking_id=b.id for update of r0;
    if r.status='held' and r.expires_at > now() then
      perform ops.fn_reservation_transition(r.id,'confirmed','Verified payment');
    else
      if r.status='held' then perform ops.fn_reservation_transition(r.id,'expired','Hold timer elapsed'); end if;
      if (select status from ops.resource_reservations where id=r.id)='expired' then
        perform ops.fn_reservation_transition(r.id,'resolution','Payment arrived after hold expiry');
      end if;
      insert into ops.coaching_resolution_tasks(booking_id,reason)
        values(b.id,'Payment received after reservation expiry') on conflict(booking_id) do nothing;
      perform core.fn_emit_event('coaching.payment_resolution','booking',b.id,b.business_unit_id,
        jsonb_build_object('reservation_id',r.id));
      return false;
    end if;
  end if;
  perform ops.fn_booking_transition(b.id,'confirmed');
  return true;
end $$;

revoke execute on function ops.fn_create_coaching_booking(uuid,uuid,uuid,uuid) from public;
grant execute on function ops.fn_create_coaching_booking(uuid,uuid,uuid,uuid) to service_role;
