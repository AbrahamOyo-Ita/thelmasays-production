-- EVT-009 ticket transfer; EVT-201..204 vendor applications, 72 hour pay window and named spaces.

-- ---------------------------------------------------------------- EVT-009
-- Whoever holds the ticket link may pass it to someone else until 48 hours before the start. The old QR stops working.
create or replace function evt.fn_transfer_ticket(p_hash bytea, p_name text, p_email text, p_new_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t evt.tickets;
  e evt.events;
  v_email text := lower(nullif(btrim(p_email), ''));
begin
  select * into t from evt.tickets where token_hash = p_hash for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Ticket not found.'); end if;
  if t.status <> 'valid' then perform core.raise_error('VALIDATION_FAILED', 'Only a valid, unused ticket can be passed on.'); end if;
  select * into e from evt.events where id = t.event_id;
  if e.starts_at <= now() + interval '48 hours' then
    perform core.raise_error('VALIDATION_FAILED', 'Tickets can be passed on until 48 hours before the start. Message us for help.');
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 120 then perform core.raise_error('VALIDATION_FAILED', 'Enter the new name.'); end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform core.raise_error('VALIDATION_FAILED', 'Enter their email so we can send the ticket.'); end if;
  if p_new_hash is null or octet_length(p_new_hash) <> 32 then perform core.raise_error('VALIDATION_FAILED', 'Bad token.'); end if;
  update evt.event_attendees set full_name = btrim(p_name), email = v_email where id = t.attendee_id;
  update evt.tickets set token_hash = p_new_hash, issued_at = now() where id = t.id;
  perform audit.fn_log('ticket.transferred', 'ticket', t.id, t.business_unit_id, jsonb_build_object('order_id', t.order_id));
  perform core.fn_emit_event('events.ticket.transferred', 'ticket', t.id, t.business_unit_id, jsonb_build_object('order_id', t.order_id, 'event_id', t.event_id));
  return t.id;
end $$;
revoke execute on function evt.fn_transfer_ticket(bytea, text, text, bytea) from public;
grant execute on function evt.fn_transfer_ticket(bytea, text, text, bytea) to service_role;

-- ---------------------------------------------------------------- vendor spaces (EVT-204)
alter table evt.events add column vendors_open boolean not null default false;

create table evt.vendor_slots (
  id uuid primary key default core.uuid_v7(),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 200),
  has_power boolean not null default false,
  fee_kobo bigint not null check (fee_kobo >= 0),
  currency char(3) not null default 'NGN',
  active boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, name)
);

create type evt.vendor_status as enum (
  'submitted', 'under_review', 'approved', 'awaiting_payment', 'confirmed', 'space_assigned', 'completed', 'rejected', 'cancelled', 'refunded');

create table evt.vendor_applications (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^VD-[2-9A-Z]{5}$'),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  email text not null,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  category text not null check (category in ('fashion', 'beauty', 'food', 'drinks', 'books', 'crafts', 'services', 'other')),
  products text not null check (char_length(btrim(products)) between 3 and 1000),
  space_needs text not null default '' check (char_length(space_needs) <= 500),
  needs_power boolean not null default false,
  documents jsonb not null default '[]' check (jsonb_typeof(documents) = 'array' and jsonb_array_length(documents) <= 2),
  status evt.vendor_status not null default 'submitted',
  slot_id uuid references evt.vendor_slots (id),
  invoice_id uuid unique references fin.invoices (id),
  pay_by timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  idempotency_key uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vendor_applications_event_idx on evt.vendor_applications (event_id, status);
-- A space holds one vendor at a time while approved, waiting for payment, confirmed or assigned.
create unique index vendor_slot_held on evt.vendor_applications (slot_id)
  where status in ('approved', 'awaiting_payment', 'confirmed', 'space_assigned', 'completed');
create unique index vendor_one_live_per_email on evt.vendor_applications (event_id, lower(email))
  where status not in ('rejected', 'cancelled', 'refunded');
create trigger vendor_applications_updated before update on evt.vendor_applications for each row execute function core.tg_set_updated_at();

create table evt.vendor_transitions (
  from_status evt.vendor_status not null,
  to_status evt.vendor_status not null,
  primary key (from_status, to_status)
);
insert into evt.vendor_transitions values
  ('submitted', 'under_review'), ('submitted', 'approved'), ('submitted', 'rejected'), ('submitted', 'cancelled'),
  ('under_review', 'approved'), ('under_review', 'rejected'), ('under_review', 'cancelled'),
  ('approved', 'awaiting_payment'), ('approved', 'confirmed'), ('approved', 'cancelled'),
  ('awaiting_payment', 'confirmed'), ('awaiting_payment', 'cancelled'),
  ('confirmed', 'space_assigned'), ('confirmed', 'cancelled'), ('confirmed', 'refunded'),
  ('space_assigned', 'completed'), ('space_assigned', 'cancelled'), ('space_assigned', 'refunded');

create table evt.vendor_status_history (
  id uuid primary key default core.uuid_v7(),
  application_id uuid not null references evt.vendor_applications (id),
  from_status evt.vendor_status,
  to_status evt.vendor_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create trigger vendor_status_audit after insert on evt.vendor_status_history
  for each row execute function audit.tg_status_history('vendor_application', 'vendor_application', 'application_id', 'evt.vendor_applications');

-- The one place vendor status changes. Staff call it through fn_decide_vendor; system steps call it directly as service.
create or replace function evt.fn_vendor_transition(p_id uuid, p_to evt.vendor_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a evt.vendor_applications;
begin
  select * into a from evt.vendor_applications where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  if not exists (select 1 from evt.vendor_transitions x where x.from_status = a.status and x.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('A vendor application cannot go from %s to %s.', a.status, p_to));
  end if;
  update evt.vendor_applications set status = p_to,
    -- Rejected, cancelled and refunded applications let go of their space.
    slot_id = case when p_to in ('rejected', 'cancelled', 'refunded') then null else slot_id end,
    pay_by = case when p_to = 'awaiting_payment' then now() + interval '72 hours' else pay_by end,
    decision_note = coalesce(nullif(btrim(p_note), ''), decision_note)
  where id = a.id;
  insert into evt.vendor_status_history (application_id, from_status, to_status, note, actor_id) values (a.id, a.status, p_to, nullif(btrim(p_note), ''), auth.uid());
  perform core.fn_emit_event('events.vendor.' || p_to::text, 'vendor_application', a.id, a.business_unit_id,
    jsonb_build_object('reference', a.reference, 'event_id', a.event_id, 'customer_id', a.customer_id));
end $$;

-- ---------------------------------------------------------------- staff
create or replace function evt.fn_save_vendor_slot(p_id uuid, p_event uuid, p_name text, p_description text, p_has_power boolean, p_fee_kobo bigint, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  e evt.events;
  v_id uuid;
begin
  select * into e from evt.events where id = coalesce((select event_id from evt.vendor_slots where id = p_id), p_event);
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  perform core.require_permission('events.manage', e.business_unit_id);
  if p_fee_kobo is null or p_fee_kobo < 0 then perform core.raise_error('VALIDATION_FAILED', 'Enter a fee of 0 or more.'); end if;
  if p_id is not null and p_fee_kobo <> (select fee_kobo from evt.vendor_slots where id = p_id)
     and exists (select 1 from evt.vendor_applications where slot_id = p_id and invoice_id is not null) then
    perform core.raise_error('VALIDATION_FAILED', 'This space is already billed. Change the fee before approving, or add a new space.');
  end if;
  if p_id is null then
    insert into evt.vendor_slots (event_id, business_unit_id, name, description, has_power, fee_kobo, active, position)
    values (e.id, e.business_unit_id, btrim(p_name), btrim(coalesce(p_description, '')), coalesce(p_has_power, false), p_fee_kobo, coalesce(p_active, true),
      (select coalesce(max(position), 0) + 1 from evt.vendor_slots where event_id = e.id))
    returning id into v_id;
  else
    update evt.vendor_slots set name = btrim(p_name), description = btrim(coalesce(p_description, '')), has_power = coalesce(p_has_power, false),
      fee_kobo = p_fee_kobo, active = coalesce(p_active, true) where id = p_id returning id into v_id;
  end if;
  perform audit.fn_log(case when p_id is null then 'vendor_slot.created' else 'vendor_slot.updated' end, 'vendor_slot', v_id, e.business_unit_id,
    jsonb_build_object('fee_kobo', p_fee_kobo));
  return v_id;
exception when unique_violation then
  perform core.raise_error('VALIDATION_FAILED', 'A space with that name already exists for this event.');
  return null;
end $$;

create or replace function evt.fn_set_vendors_open(p_event uuid, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e evt.events;
begin
  select * into e from evt.events where id = p_event;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  perform core.require_permission('events.manage', e.business_unit_id);
  update evt.events set vendors_open = coalesce(p_open, false) where id = e.id;
  perform audit.fn_log(case when p_open then 'event.vendors_opened' else 'event.vendors_closed' end, 'event', e.id, e.business_unit_id, '{}');
end $$;

-- EVT-202/203/204 decisions. Approving needs a free space; the space is held from that moment (unique index).
create or replace function evt.fn_decide_vendor(p_id uuid, p_to evt.vendor_status, p_slot uuid default null, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a evt.vendor_applications;
  s evt.vendor_slots;
begin
  select * into a from evt.vendor_applications where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  perform core.require_permission('events.manage', a.business_unit_id);
  if p_to not in ('under_review', 'approved', 'rejected', 'space_assigned', 'completed', 'cancelled', 'refunded') then
    perform core.raise_error('VALIDATION_FAILED', 'Payment moves this application on its own.');
  end if;
  if p_to in ('rejected', 'cancelled', 'refunded') and char_length(btrim(coalesce(p_note, ''))) < 3 then
    perform core.raise_error('VALIDATION_FAILED', 'Say why, for the record.');
  end if;
  if p_to = 'refunded' and a.invoice_id is not null and not exists (select 1 from fin.refunds r where r.invoice_id = a.invoice_id) then
    perform core.raise_error('VALIDATION_FAILED', 'Request the refund in Finance first.');
  end if;
  if p_to in ('approved', 'space_assigned') or (p_slot is not null and a.status in ('approved', 'awaiting_payment', 'confirmed', 'space_assigned')) then
    select * into s from evt.vendor_slots where id = coalesce(p_slot, a.slot_id) and event_id = a.event_id for update;
    if not found or not s.active then perform core.raise_error('VALIDATION_FAILED', 'Choose a space for this vendor.'); end if;
    if exists (select 1 from evt.vendor_applications x where x.slot_id = s.id and x.id <> a.id
               and x.status in ('approved', 'awaiting_payment', 'confirmed', 'space_assigned', 'completed')) then
      perform core.raise_error('VALIDATION_FAILED', format('%s is already taken. Choose another space.', s.name));
    end if;
    if a.invoice_id is not null and a.slot_id is distinct from s.id and s.fee_kobo <> (select fee_kobo from evt.vendor_slots where id = a.slot_id) then
      perform core.raise_error('VALIDATION_FAILED', 'That space has a different fee from the one billed. Choose a space with the same fee.');
    end if;
    update evt.vendor_applications set slot_id = s.id where id = a.id;
    if a.slot_id is not null and a.slot_id <> s.id then
      perform audit.fn_log('vendor_application.space_changed', 'vendor_application', a.id, a.business_unit_id, jsonb_build_object('from', a.slot_id, 'to', s.id));
    end if;
  end if;
  if p_to = 'space_assigned' and a.status = 'space_assigned' then return; end if;
  perform evt.fn_vendor_transition(a.id, p_to, p_note);
end $$;

-- System step after approval (and the cron retry): the fee comes from the space, never from a person.
create or replace function evt.fn_bill_vendor(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a evt.vendor_applications;
  s evt.vendor_slots;
  e evt.events;
  v_invoice uuid;
begin
  select * into a from evt.vendor_applications where id = p_id for update;
  if not found or a.status <> 'approved' then return a.invoice_id; end if;
  select * into s from evt.vendor_slots where id = a.slot_id;
  select * into e from evt.events where id = a.event_id;
  if s.fee_kobo = 0 then
    perform evt.fn_vendor_transition(a.id, 'confirmed', 'No fee for this space');
    return null;
  end if;
  v_invoice := fin.fn_issue_invoice(fin.fn_create_order(a.business_unit_id, a.customer_id, 'Vendor space: ' || e.name || ', ' || s.name, 'vendor_application', a.id, s.currency),
    'full', s.fee_kobo, now() + interval '72 hours');
  update evt.vendor_applications set invoice_id = v_invoice where id = a.id;
  perform evt.fn_vendor_transition(a.id, 'awaiting_payment', 'Pay link sent');
  return v_invoice;
end $$;

-- Paid in full confirms the space.
create or replace function evt.tg_vendor_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a evt.vendor_applications;
  v_outstanding bigint;
begin
  select * into a from evt.vendor_applications where invoice_id = new.invoice_id for update;
  if not found or a.status <> 'awaiting_payment' then
    if found and a.status = 'cancelled' then
      perform core.fn_emit_event('events.vendor.paid_after_release', 'vendor_application', a.id, a.business_unit_id,
        jsonb_build_object('reference', a.reference, 'event_id', a.event_id, 'invoice_id', a.invoice_id));
    end if;
    return new;
  end if;
  select b.outstanding_kobo into v_outstanding from fin.invoice_balance b where b.invoice_id = new.invoice_id;
  if coalesce(v_outstanding, 1) > 0 then return new; end if;
  perform evt.fn_vendor_transition(a.id, 'confirmed', 'Paid in full');
  return new;
end $$;
create trigger payment_allocations_vendor after insert on fin.payment_allocations
  for each row execute function evt.tg_vendor_paid();

-- A receipt under review keeps the space: the 72 hours stop counting while staff check.
create or replace function evt.vendor_receipt_pending(p_invoice uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from fin.bank_transfers t where t.invoice_id = p_invoice and t.status = 'submitted')
$$;

-- EVT-203: unpaid approvals release their space after 72 hours; their invoice is voided.
create or replace function evt.fn_sweep_vendors() returns table (application_id uuid, outcome text)
language plpgsql security definer set search_path = '' as $$
declare
  a record;
begin
  for a in select x.id, x.invoice_id from evt.vendor_applications x
           where x.status = 'awaiting_payment' and x.pay_by <= now() and not evt.vendor_receipt_pending(x.invoice_id)
           order by x.pay_by limit 200 for update skip locked loop
    perform evt.fn_vendor_transition(a.id, 'cancelled', 'Not paid within 72 hours. Space released.');
    if exists (select 1 from fin.invoices i where i.id = a.invoice_id and i.status = 'issued')
       and not exists (select 1 from fin.payment_allocations pa where pa.invoice_id = a.invoice_id) then
      perform fin.fn_void_invoice(a.invoice_id, 'Vendor space released');
    end if;
    application_id := a.id; outcome := 'released'; return next;
  end loop;
  for a in select x.id from evt.vendor_applications x where x.status = 'approved' and x.invoice_id is null order by x.updated_at limit 100 loop
    application_id := a.id; outcome := 'unbilled'; return next;
  end loop;
end $$;

-- ---------------------------------------------------------------- applying (EVT-201)
create or replace function evt.fn_apply_vendor(p_event uuid, p_contact_name text, p_email text, p_phone_e164 text, p_business_name text, p_category text,
  p_products text, p_space_needs text, p_needs_power boolean, p_documents jsonb, p_idempotency_key uuid)
returns table (application_id uuid, reference text, created boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  e evt.events;
  v_email text := lower(nullif(btrim(p_email), ''));
  v_customer uuid;
  v_ref text;
  v_id uuid;
  d jsonb;
begin
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('vendor:' || p_idempotency_key::text, 0));
    if exists (select 1 from evt.vendor_applications x where x.idempotency_key = p_idempotency_key) then
      return query select x.id, x.reference, false from evt.vendor_applications x where x.idempotency_key = p_idempotency_key;
      return;
    end if;
  end if;
  select * into e from evt.events where id = p_event;
  if not found or e.status <> 'published' or not e.vendors_open or e.starts_at <= now() then
    perform core.raise_error('NOT_FOUND', 'This event is not taking vendor applications.');
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform core.raise_error('VALIDATION_FAILED', 'Enter a valid email.'); end if;
  if char_length(btrim(coalesce(p_contact_name, ''))) not between 2 and 120 then perform core.raise_error('VALIDATION_FAILED', 'Enter your name.'); end if;
  for d in select * from jsonb_array_elements(coalesce(p_documents, '[]')) loop
    if (d ->> 'path') !~ '^vendors/[0-9a-f-]{36}/doc[12]\.(jpg|png|webp|pdf)$' or char_length(coalesce(d ->> 'label', '')) > 80 then
      perform core.raise_error('VALIDATION_FAILED', 'Documents must be uploaded files.');
    end if;
  end loop;
  if exists (select 1 from evt.vendor_applications x where x.event_id = e.id and lower(x.email) = v_email and x.status not in ('rejected', 'cancelled', 'refunded')) then
    perform core.raise_error('DUPLICATE_APPLICATION', 'You already applied as a vendor for this event. Check your email for its reference.');
  end if;
  v_customer := crm.fn_customer_for_intake(p_contact_name, v_email, p_phone_e164);
  for attempt in 1 .. 8 loop
    v_ref := 'VD-' || core.random_code(5);
    begin
      insert into evt.vendor_applications (reference, event_id, business_unit_id, customer_id, email, business_name, category, products, space_needs, needs_power,
        documents, idempotency_key)
      values (v_ref, e.id, e.business_unit_id, v_customer, v_email, btrim(p_business_name), p_category, btrim(p_products), btrim(coalesce(p_space_needs, '')),
        coalesce(p_needs_power, false), coalesce(p_documents, '[]'), p_idempotency_key)
      returning id into v_id;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into evt.vendor_status_history (application_id, from_status, to_status, actor_id) values (v_id, null, 'submitted', null);
  perform core.fn_emit_event('events.vendor.submitted', 'vendor_application', v_id, e.business_unit_id,
    jsonb_build_object('reference', v_ref, 'event_id', e.id, 'customer_id', v_customer));
  return query select v_id, v_ref, true;
exception when check_violation then
  perform core.raise_error('VALIDATION_FAILED', 'Some details need another look.');
end $$;

-- Public: is this event taking vendors, and which spaces are free (names and fees only, never who has them).
create or replace function evt.fn_public_vendor_info(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('event_id', e.id, 'name', e.name, 'slug', e.slug, 'starts_at', e.starts_at, 'venue', e.venue, 'open', e.vendors_open and e.starts_at > now(),
    'spaces_free', (select count(*) from evt.vendor_slots s where s.event_id = e.id and s.active
       and not exists (select 1 from evt.vendor_applications x where x.slot_id = s.id and x.status in ('approved', 'awaiting_payment', 'confirmed', 'space_assigned', 'completed'))),
    'from_kobo', (select min(s.fee_kobo)::text from evt.vendor_slots s where s.event_id = e.id and s.active))
  from evt.events e where e.slug = lower(btrim(p_slug)) and e.status = 'published'
$$;

-- ---------------------------------------------------------------- access
alter table evt.vendor_slots enable row level security;
alter table evt.vendor_applications enable row level security;
alter table evt.vendor_transitions enable row level security;
alter table evt.vendor_status_history enable row level security;
revoke all on evt.vendor_slots, evt.vendor_applications, evt.vendor_transitions, evt.vendor_status_history from public, anon, authenticated;
grant select on evt.vendor_slots, evt.vendor_applications, evt.vendor_transitions, evt.vendor_status_history to authenticated, service_role;
create policy vendor_slots_staff on evt.vendor_slots for select to authenticated using (evt.can_manage(business_unit_id));
create policy vendor_applications_staff on evt.vendor_applications for select to authenticated using (evt.can_manage(business_unit_id));
create policy vendor_transitions_read on evt.vendor_transitions for select to authenticated using (true);
create policy vendor_history_staff on evt.vendor_status_history for select to authenticated
  using (exists (select 1 from evt.vendor_applications a where a.id = application_id and evt.can_manage(a.business_unit_id)));
create or replace function evt.auth_can_read_vendor(p_customer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from evt.vendor_applications a where a.customer_id = p_customer and evt.can_manage(a.business_unit_id))
$$;
grant execute on function evt.auth_can_read_vendor(uuid) to authenticated, service_role;
create policy customers_read_vendors on crm.customers for select to authenticated using (evt.auth_can_read_vendor(id));

revoke execute on function evt.fn_vendor_transition(uuid, evt.vendor_status, text), evt.fn_save_vendor_slot(uuid, uuid, text, text, boolean, bigint, boolean),
  evt.fn_set_vendors_open(uuid, boolean), evt.fn_decide_vendor(uuid, evt.vendor_status, uuid, text), evt.fn_bill_vendor(uuid), evt.fn_sweep_vendors(),
  evt.fn_apply_vendor(uuid, text, text, text, text, text, text, text, boolean, jsonb, uuid), evt.fn_public_vendor_info(text), evt.vendor_receipt_pending(uuid) from public;
grant execute on function evt.fn_save_vendor_slot(uuid, uuid, text, text, boolean, bigint, boolean), evt.fn_set_vendors_open(uuid, boolean),
  evt.fn_decide_vendor(uuid, evt.vendor_status, uuid, text) to authenticated;
grant execute on function evt.fn_vendor_transition(uuid, evt.vendor_status, text), evt.fn_bill_vendor(uuid), evt.fn_sweep_vendors(),
  evt.fn_apply_vendor(uuid, text, text, text, text, text, text, text, boolean, jsonb, uuid) to service_role;
grant execute on function evt.fn_public_vendor_info(text) to anon, authenticated, service_role;

-- Portal: a vendor sees their own applications with status, space name and pay window.
create or replace function crm.fn_my_vendor_applications() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or crm.my_verified_email() is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'reference', a.reference, 'status', a.status, 'event', e.name, 'starts_at', e.starts_at,
      'business_name', a.business_name, 'space', s.name, 'pay_by', a.pay_by, 'invoice_id', a.invoice_id) order by a.created_at desc)
    from evt.vendor_applications a join evt.events e on e.id = a.event_id left join evt.vendor_slots s on s.id = a.slot_id
    where a.customer_id in (select crm.my_customer_ids())), '[]');
end $$;
revoke execute on function crm.fn_my_vendor_applications() from public;
grant execute on function crm.fn_my_vendor_applications() to authenticated;

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('events.vendor.submitted', 'vendors', 'normal', 'permission', 'events.manage', 'New vendor application. {unit}.', 'Reference {reference}.', '/admin/events'),
  ('events.vendor.confirmed', 'vendors', 'low', 'permission', 'events.manage', 'Vendor space paid. {unit}.', 'Reference {reference}. Assign the space.', '/admin/events'),
  ('events.vendor.paid_after_release', 'payment', 'critical', 'permission', 'finance.read', 'Vendor paid after release. {unit}.', 'Decide on a space or a refund for {reference}.', '/admin/events'),
  ('events.vendor.awaiting_payment', 'vendors', 'high', 'customer', null, 'Your vendor space is approved. {unit}.', 'Reference {reference}. Pay within 72 hours to keep it.', '/account'),
  ('events.vendor.space_assigned', 'vendors', 'high', 'customer', null, 'Your vendor space is assigned. {unit}.', 'Reference {reference}.', '/account');
