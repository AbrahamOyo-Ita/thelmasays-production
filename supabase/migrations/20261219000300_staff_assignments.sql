-- CLN-008/009: capacity is a database exclusion constraint; field jobs expose only minimal details.
create table ops.booking_assignments (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  staff_id uuid not null references auth.users(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  during tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  idempotency_key uuid not null unique,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (ends_at > starts_at),
  exclude using gist (staff_id with =, during with &&) where (cancelled_at is null)
);
create index booking_assignments_booking_idx on ops.booking_assignments (booking_id) where cancelled_at is null;
create index booking_assignments_staff_idx on ops.booking_assignments (staff_id, starts_at) where cancelled_at is null;
create trigger booking_assignments_updated before update on ops.booking_assignments
  for each row execute function core.tg_set_updated_at();

alter table ops.booking_assignments enable row level security;
revoke all on ops.booking_assignments from public, anon, authenticated;
grant select on ops.booking_assignments to authenticated;
grant all on ops.booking_assignments to service_role;
create policy booking_assignments_read on ops.booking_assignments for select to authenticated using (
  core.auth_has_permission('booking.read', business_unit_id) or staff_id = auth.uid());

create or replace function ops.fn_assign_staff(p_booking uuid, p_staff uuid, p_start timestamptz, p_end timestamptz,
  p_idempotency_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
  v_id uuid;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED', 'An idempotency key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:assignment:' || p_idempotency_key::text, 0));
  select id into v_id from ops.booking_assignments where idempotency_key = p_idempotency_key;
  if v_id is not null then
    if not exists (select 1 from ops.booking_assignments where id = v_id and booking_id = p_booking and staff_id = p_staff) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This key belongs to another assignment.');
    end if;
    return v_id;
  end if;
  select * into b from ops.bookings where id = p_booking for update;
  if b.id is null then perform core.raise_error('NOT_FOUND', 'Booking not found.'); end if;
  perform core.require_permission('booking.assign', b.business_unit_id);
  if b.status not in ('confirmed','assigned') then
    perform core.raise_error('INVALID_TRANSITION', 'Confirm the booking before assigning staff.');
  end if;
  if p_start is null or p_end is null or p_start <> b.scheduled_start_at or p_end <> b.scheduled_end_at then
    perform core.raise_error('VALIDATION_FAILED', 'The assignment must match the booked time.');
  end if;
  if not exists (
    select 1 from core.staff_memberships m join core.role_permissions rp on rp.role_id = m.role_id
    where m.user_id = p_staff and rp.permission_key = 'booking.work'
      and (m.business_unit_id is null or m.business_unit_id = b.business_unit_id)
  ) then perform core.raise_error('FORBIDDEN', 'That staff member cannot work this business.'); end if;
  insert into ops.booking_assignments (booking_id, business_unit_id, staff_id, starts_at, ends_at, idempotency_key, created_by)
  values (b.id, b.business_unit_id, p_staff, p_start, p_end, p_idempotency_key, auth.uid())
  returning id into v_id;
  if b.status = 'confirmed' then perform ops.fn_booking_transition(b.id, 'assigned'); end if;
  perform core.fn_emit_event('booking.staff_assigned', 'booking', b.id, b.business_unit_id,
    jsonb_build_object('reference', b.reference, 'assignment_id', v_id, 'staff_id', p_staff));
  return v_id;
end $$;

create or replace function ops.fn_unassign_staff(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a ops.booking_assignments;
begin
  select * into a from ops.booking_assignments where id = p_assignment for update;
  if a.id is null then perform core.raise_error('NOT_FOUND', 'Assignment not found.'); end if;
  perform core.require_permission('booking.assign', a.business_unit_id);
  update ops.booking_assignments set cancelled_at = now() where id = a.id and cancelled_at is null;
  perform core.fn_emit_event('booking.staff_unassigned', 'booking', a.booking_id, a.business_unit_id,
    jsonb_build_object('assignment_id', a.id, 'staff_id', a.staff_id));
end $$;

create or replace function ops.fn_my_jobs()
returns table (booking_id uuid, reference text, status ops.booking_status, starts_at timestamptz, ends_at timestamptz,
  address text, landmark text, access_notes text, customer_first_name text, phone_masked text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.reference, b.status, a.starts_at, a.ends_at,
    e.details->>'address', e.details->>'landmark', e.details->>'accessNotes',
    split_part(c.full_name, ' ', 1),
    case when c.phone_e164 is null then null else '••••' || right(c.phone_e164, 4) end
  from ops.booking_assignments a join ops.bookings b on b.id = a.booking_id
  join crm.enquiries e on e.id = b.enquiry_id join crm.customers c on c.id = b.customer_id
  where a.staff_id = auth.uid() and a.cancelled_at is null
    and b.status in ('assigned','in_progress','completed')
    and core.auth_has_permission('booking.work', b.business_unit_id)
  order by a.starts_at desc
$$;

-- The trigger runs in the verified settlement transaction after allocation. One allocation means one attempt.
create or replace function ops.tg_confirm_on_deposit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_booking uuid;
begin
  select id into v_booking from ops.bookings where deposit_invoice_id = new.invoice_id;
  if v_booking is not null then perform ops.fn_try_confirm_booking(v_booking); end if;
  return new;
end $$;
create trigger confirm_on_deposit after insert on fin.payment_allocations
  for each row execute function ops.tg_confirm_on_deposit();

revoke execute on function ops.fn_assign_staff(uuid,uuid,timestamptz,timestamptz,uuid),
  ops.fn_unassign_staff(uuid), ops.fn_my_jobs() from public;
grant execute on function ops.fn_assign_staff(uuid,uuid,timestamptz,timestamptz,uuid),
  ops.fn_unassign_staff(uuid), ops.fn_my_jobs() to authenticated, service_role;
