-- OPS-BOOKING / CLN-007: shared booking state machine; cleaning is the first kind.
create type ops.booking_kind as enum ('cleaning', 'coaching', 'engagement');
create type ops.booking_status as enum ('submitted', 'under_review', 'quoted', 'awaiting_payment',
  'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled', 'disputed');

create table ops.bookings (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^[A-Z]{2,3}-[2-9A-Z]{5}$'),
  kind ops.booking_kind not null,
  enquiry_id uuid unique references crm.enquiries(id),
  business_unit_id uuid not null references core.business_units(id),
  customer_id uuid not null references crm.customers(id),
  status ops.booking_status not null default 'submitted',
  scheduled_start_at timestamptz,
  scheduled_end_at timestamptz,
  quote_id uuid,
  order_id uuid references fin.billable_orders(id),
  deposit_invoice_id uuid references fin.invoices(id),
  total_kobo bigint check (total_kobo is null or total_kobo >= 0),
  deposit_kobo bigint check (deposit_kobo is null or deposit_kobo >= 0),
  currency char(3) not null default 'NGN',
  out_of_area boolean not null default false,
  idempotency_key uuid unique,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check ((scheduled_start_at is null and scheduled_end_at is null) or
         (scheduled_start_at is not null and scheduled_end_at > scheduled_start_at)),
  check (deposit_kobo is null or total_kobo is null or deposit_kobo <= total_kobo)
);
create trigger bookings_updated before update on ops.bookings for each row execute function core.tg_set_updated_at();
create index bookings_unit_status_idx on ops.bookings (business_unit_id, status, created_at desc);
create index bookings_schedule_idx on ops.bookings (scheduled_start_at) where scheduled_start_at is not null;

create table ops.booking_status_history (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null references ops.bookings(id),
  from_status ops.booking_status,
  to_status ops.booking_status not null,
  reason text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index booking_history_idx on ops.booking_status_history (booking_id, created_at);

create table ops.booking_transitions (
  from_status ops.booking_status not null,
  to_status ops.booking_status not null,
  primary key (from_status, to_status)
);
insert into ops.booking_transitions values
  ('submitted','under_review'), ('under_review','quoted'), ('under_review','awaiting_payment'),
  ('quoted','awaiting_payment'), ('awaiting_payment','confirmed'), ('confirmed','assigned'),
  ('assigned','in_progress'), ('in_progress','completed'), ('completed','disputed'),
  ('disputed','completed'), ('disputed','cancelled'), ('cancelled','under_review'),
  ('submitted','cancelled'), ('under_review','cancelled'), ('quoted','cancelled'),
  ('awaiting_payment','cancelled'), ('confirmed','cancelled'), ('assigned','cancelled'),
  ('in_progress','cancelled');

alter table ops.bookings enable row level security;
alter table ops.booking_status_history enable row level security;
alter table ops.booking_transitions enable row level security;
revoke all on ops.bookings, ops.booking_status_history, ops.booking_transitions from public, anon, authenticated;
grant select on ops.bookings, ops.booking_status_history, ops.booking_transitions to authenticated;
grant all on ops.bookings, ops.booking_status_history, ops.booking_transitions to service_role;
create policy bookings_read on ops.bookings for select to authenticated using (
  core.auth_has_permission('booking.read', business_unit_id) or core.auth_is_owner_of_customer(customer_id));
create policy booking_history_read on ops.booking_status_history for select to authenticated using (
  exists (select 1 from ops.bookings b where b.id = booking_id and
    (core.auth_has_permission('booking.read', b.business_unit_id) or core.auth_is_owner_of_customer(b.customer_id))));
create policy booking_transitions_read on ops.booking_transitions for select to authenticated using (true);

create or replace function ops.fn_create_booking(p_enquiry uuid, p_idempotency_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e crm.enquiries;
  v_id uuid;
  v_area text;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED', 'An idempotency key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:booking:' || p_idempotency_key::text, 0));
  select id into v_id from ops.bookings where idempotency_key = p_idempotency_key;
  if v_id is not null then
    if not exists (select 1 from ops.bookings where id = v_id and enquiry_id = p_enquiry) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This key belongs to another booking.');
    end if;
    return v_id;
  end if;
  select * into e from crm.enquiries where id = p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND', 'Enquiry not found.'); end if;
  perform core.require_permission('booking.write', e.business_unit_id);
  select id into v_id from ops.bookings where enquiry_id = p_enquiry;
  if v_id is not null then return v_id; end if;
  if (select slug from core.business_units where id = e.business_unit_id) <> 'crystal-clean' then
    perform core.raise_error('VALIDATION_FAILED', 'This booking source is not available yet.');
  end if;
  v_area := nullif(e.details->>'area', '');
  insert into ops.bookings (reference, kind, enquiry_id, business_unit_id, customer_id, out_of_area, idempotency_key, created_by)
  values (e.reference, 'cleaning', e.id, e.business_unit_id, e.customer_id,
    v_area is not null and not exists (
      select 1 from ops.service_areas a where a.business_unit_id = e.business_unit_id
      and a.active and lower(a.area) = lower(v_area)), p_idempotency_key, auth.uid())
  returning id into v_id;
  insert into ops.booking_status_history (booking_id, to_status, actor_id) values (v_id, 'submitted', auth.uid());
  perform core.fn_emit_event('booking.submitted', 'booking', v_id, e.business_unit_id,
    jsonb_build_object('reference', e.reference, 'enquiry_id', e.id));
  return v_id;
end $$;

create or replace function ops.fn_booking_transition(p_booking uuid, p_to ops.booking_status, p_reason text default null)
returns ops.booking_status language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
begin
  select * into b from ops.bookings where id = p_booking for update;
  if b.id is null then perform core.raise_error('NOT_FOUND', 'Booking not found.'); end if;
  if p_to in ('in_progress','completed') then
    if auth.uid() is not null and not (
      core.auth_has_permission('booking.write', b.business_unit_id) or
      exists (select 1 from ops.booking_assignments a where a.booking_id = b.id and a.staff_id = auth.uid() and a.cancelled_at is null)
    ) then perform core.raise_error('FORBIDDEN', 'This job is not assigned to you.'); end if;
  else
    perform core.require_permission('booking.write', b.business_unit_id);
  end if;
  if not exists (select 1 from ops.booking_transitions where from_status = b.status and to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', 'That booking move is not allowed.');
  end if;
  if p_to = 'confirmed' and (b.scheduled_start_at is null or b.scheduled_end_at is null) then
    perform core.raise_error('VALIDATION_FAILED', 'Set the booking time before confirming.');
  end if;
  if p_to = 'assigned' and not exists (select 1 from ops.booking_assignments
    where booking_id = b.id and cancelled_at is null) then
    perform core.raise_error('VALIDATION_FAILED', 'Assign a team member first.');
  end if;
  if p_to = 'in_progress' and now() < date_trunc('day', b.scheduled_start_at at time zone 'Africa/Lagos') at time zone 'Africa/Lagos' then
    perform core.raise_error('INVALID_TRANSITION', 'The job cannot start before its scheduled day.');
  end if;
  if (p_to = 'cancelled' or (p_to = 'under_review' and b.status = 'cancelled')) and nullif(trim(p_reason), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add a reason.');
  end if;
  if p_to = 'disputed' and (b.completed_at is null or b.completed_at < now() - interval '48 hours') then
    perform core.raise_error('INVALID_TRANSITION', 'The 48-hour dispute window has closed.');
  end if;
  update ops.bookings set status = p_to, completed_at = case when p_to = 'completed' then now() else completed_at end
  where id = b.id;
  insert into ops.booking_status_history (booking_id, from_status, to_status, reason, actor_id)
  values (b.id, b.status, p_to, nullif(trim(p_reason), ''), auth.uid());
  perform core.fn_emit_event('booking.' || p_to::text, 'booking', b.id, b.business_unit_id,
    jsonb_build_object('reference', b.reference, 'from', b.status, 'to', p_to));
  if p_to in ('cancelled','disputed') then perform audit.fn_log('booking.' || p_to::text, 'booking', b.id, b.business_unit_id,
    jsonb_build_object('from', b.status, 'to', p_to)); end if;
  return p_to;
end $$;

create or replace function ops.fn_set_booking_schedule(p_booking uuid, p_start timestamptz, p_end timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
begin
  select * into b from ops.bookings where id = p_booking for update;
  if b.id is null then perform core.raise_error('NOT_FOUND', 'Booking not found.'); end if;
  perform core.require_permission('booking.write', b.business_unit_id);
  if p_start is null or p_end <= p_start or p_end > p_start + interval '24 hours' then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a valid start and end time.');
  end if;
  if b.status in ('assigned','in_progress','completed','cancelled','disputed') then
    perform core.raise_error('INVALID_TRANSITION', 'This booking needs a reschedule request.');
  end if;
  update ops.bookings set scheduled_start_at = p_start, scheduled_end_at = p_end where id = b.id;
  perform core.fn_emit_event('booking.scheduled', 'booking', b.id, b.business_unit_id,
    jsonb_build_object('reference', b.reference));
  perform ops.fn_try_confirm_booking(b.id);
end $$;

-- Called by the payment allocation trigger, and by scheduling/quote acceptance for no-deposit bookings.
create or replace function ops.fn_try_confirm_booking(p_booking uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
  v_paid bigint;
begin
  select * into b from ops.bookings where id = p_booking for update;
  if b.id is null or b.status <> 'awaiting_payment' or b.scheduled_start_at is null then return false; end if;
  if b.deposit_kobo is null then return false; end if;
  if b.deposit_kobo > 0 then
    select coalesce(sum(a.amount_kobo) filter (where t.status = 'succeeded'), 0)::bigint into v_paid
    from fin.payment_allocations a join fin.payment_transactions t on t.id = a.transaction_id
    where a.invoice_id = b.deposit_invoice_id;
    if v_paid < b.deposit_kobo then return false; end if;
  end if;
  perform ops.fn_booking_transition(b.id, 'confirmed');
  return true;
end $$;

revoke execute on function ops.fn_create_booking(uuid,uuid), ops.fn_booking_transition(uuid,ops.booking_status,text),
  ops.fn_set_booking_schedule(uuid,timestamptz,timestamptz), ops.fn_try_confirm_booking(uuid) from public;
grant execute on function ops.fn_create_booking(uuid,uuid), ops.fn_booking_transition(uuid,ops.booking_status,text),
  ops.fn_set_booking_schedule(uuid,timestamptz,timestamptz) to authenticated, service_role;
grant execute on function ops.fn_try_confirm_booking(uuid) to service_role;
