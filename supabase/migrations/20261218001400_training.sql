-- TRN-001..003 (PRD section 11): programmes, cohorts and registrations, shared later by HerHaven (HHV-001).
-- Capacity is protected by a row lock on the cohort. A seat is held 30 minutes for payment, kept while a bank
-- transfer receipt waits for staff (D-034), and confirmed by the database the moment the invoice is fully paid.

insert into core.permissions (key, description, sensitive) values
  ('training.manage', 'Manage programmes, cohorts and registrations', false);
insert into core.role_permissions (role_id, permission_key)
select r.id, 'training.manage' from core.roles r where r.key in ('owner', 'general_manager', 'unit_manager');

-- ---------------------------------------------------------------- programmes and cohorts
create type ops.programme_kind as enum ('training', 'mentorship', 'leadership', 'membership', 'workshop', 'networking', 'initiative');
create type ops.programme_status as enum ('draft', 'published', 'archived');
create type ops.cohort_status as enum ('draft', 'open', 'closed', 'running', 'completed', 'cancelled');
create type ops.registration_status as enum ('held', 'awaiting_review', 'confirmed', 'waitlisted', 'offered', 'expired', 'cancelled');

create table ops.programmes (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  kind ops.programme_kind not null default 'training',
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title text not null check (char_length(trim(title)) between 3 and 120),
  summary text not null default '' check (char_length(summary) <= 600),
  status ops.programme_status not null default 'draft',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger programmes_updated before update on ops.programmes for each row execute function core.tg_set_updated_at();

create table ops.cohorts (
  id uuid primary key default core.uuid_v7(),
  programme_id uuid not null references ops.programmes (id),
  business_unit_id uuid not null references core.business_units (id),
  name text not null check (char_length(trim(name)) between 2 and 80),
  starts_on date not null,
  ends_on date not null,
  schedule text not null default '' check (char_length(schedule) <= 200),
  location text not null default '' check (char_length(location) <= 200),
  capacity int not null check (capacity between 1 and 10000),
  fee_kobo bigint not null default 0 check (fee_kobo >= 0),
  currency char(3) not null default 'NGN',
  status ops.cohort_status not null default 'draft',
  registration_closes_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index cohorts_programme_idx on ops.cohorts (programme_id, starts_on);
create trigger cohorts_updated before update on ops.cohorts for each row execute function core.tg_set_updated_at();

create table ops.registrations (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^[A-Z]{2,3}-[2-9A-Z]{5}$'),
  cohort_id uuid not null references ops.cohorts (id),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  status ops.registration_status not null,
  hold_expires_at timestamptz,
  order_id uuid references fin.billable_orders (id),
  invoice_id uuid unique references fin.invoices (id),
  idempotency_key uuid unique,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('held', 'offered') or hold_expires_at is not null),
  check (status <> 'confirmed' or confirmed_at is not null)
);
create index registrations_cohort_idx on ops.registrations (cohort_id, status, created_at);
create trigger registrations_updated before update on ops.registrations for each row execute function core.tg_set_updated_at();

create table ops.registration_transitions (
  from_status ops.registration_status not null,
  to_status ops.registration_status not null,
  primary key (from_status, to_status)
);
insert into ops.registration_transitions values
  ('held', 'awaiting_review'), ('held', 'confirmed'), ('held', 'expired'), ('held', 'cancelled'),
  ('awaiting_review', 'confirmed'), ('awaiting_review', 'held'), ('awaiting_review', 'cancelled'),
  ('offered', 'awaiting_review'), ('offered', 'confirmed'), ('offered', 'expired'), ('offered', 'cancelled'),
  ('waitlisted', 'offered'), ('waitlisted', 'cancelled'),
  ('expired', 'confirmed'), ('expired', 'cancelled'),
  ('confirmed', 'cancelled');

create table ops.registration_status_history (
  id uuid primary key default core.uuid_v7(),
  registration_id uuid not null references ops.registrations (id),
  from_status ops.registration_status,
  to_status ops.registration_status not null,
  actor_id uuid,
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now()
);

create table ops.cohort_status_history (
  id uuid primary key default core.uuid_v7(),
  cohort_id uuid not null references ops.cohorts (id),
  from_status ops.cohort_status,
  to_status ops.cohort_status not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create table ops.programme_status_history (
  id uuid primary key default core.uuid_v7(),
  programme_id uuid not null references ops.programmes (id),
  from_status ops.programme_status,
  to_status ops.programme_status not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS
alter table ops.programmes enable row level security;
alter table ops.cohorts enable row level security;
alter table ops.registrations enable row level security;
alter table ops.registration_transitions enable row level security;
alter table ops.registration_status_history enable row level security;
alter table ops.cohort_status_history enable row level security;
alter table ops.programme_status_history enable row level security;
revoke all on ops.programmes, ops.cohorts, ops.registrations, ops.registration_transitions, ops.registration_status_history,
  ops.cohort_status_history, ops.programme_status_history from public, anon, authenticated;
grant usage on schema ops to authenticated, service_role;
grant select on ops.programmes, ops.cohorts, ops.registrations, ops.registration_status_history to authenticated;
grant select on ops.programmes, ops.cohorts, ops.registrations, ops.registration_transitions, ops.registration_status_history,
  ops.cohort_status_history, ops.programme_status_history to service_role;

create or replace function ops.can_see_training(p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission('training.manage', p_unit) or core.auth_has_permission('training.attendance.write', p_unit)
$$;
grant execute on function ops.can_see_training(uuid) to authenticated, service_role;

create policy programmes_staff on ops.programmes for select to authenticated using (ops.can_see_training(business_unit_id));
create policy cohorts_staff on ops.cohorts for select to authenticated using (ops.can_see_training(business_unit_id));
create policy registrations_staff on ops.registrations for select to authenticated using (ops.can_see_training(business_unit_id));
create policy registrations_own on ops.registrations for select to authenticated
  using (exists (select 1 from crm.customers c where c.id = customer_id and c.user_id = auth.uid()));
create policy registration_history_staff on ops.registration_status_history for select to authenticated
  using (exists (select 1 from ops.registrations r where r.id = registration_id and ops.can_see_training(r.business_unit_id)));

-- Training staff need the names on their class list. A separate policy (policies are OR'ed) so the shared
-- crm.auth_can_read_customer stays untouched; security definer so the two policies never recurse.
create or replace function ops.auth_can_read_registrant(p_customer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ops.registrations r where r.customer_id = p_customer and ops.can_see_training(r.business_unit_id))
$$;
grant execute on function ops.auth_can_read_registrant(uuid) to authenticated, service_role;
create policy customers_read_registrants on crm.customers for select to authenticated using (ops.auth_can_read_registrant(id));

-- ---------------------------------------------------------------- seats
-- A seat is taken by a confirmed registration, a receipt waiting for staff, or a live hold.
create or replace function ops.seats_taken(p_cohort uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from ops.registrations r
  where r.cohort_id = p_cohort
    and (r.status in ('confirmed', 'awaiting_review') or (r.status in ('held', 'offered') and r.hold_expires_at > now()))
$$;
grant execute on function ops.seats_taken(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- transitions
create or replace function ops.fn_registration_transition(p_id uuid, p_to ops.registration_status, p_reason text default null,
  p_hold_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r ops.registrations;
begin
  select * into r from ops.registrations where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Registration not found.'); end if;
  if not exists (select 1 from ops.registration_transitions t where t.from_status = r.status and t.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('A registration cannot go from %s to %s.', r.status, p_to));
  end if;
  update ops.registrations
  set status = p_to,
      hold_expires_at = case when p_to in ('held', 'offered') then p_hold_until else null end,
      confirmed_at = case when p_to = 'confirmed' then now() else confirmed_at end
  where id = r.id;
  insert into ops.registration_status_history (registration_id, from_status, to_status, actor_id, reason)
  values (r.id, r.status, p_to, auth.uid(), p_reason);
  perform core.fn_emit_event('training.registration.' || p_to::text, 'registration', r.id, r.business_unit_id,
    jsonb_build_object('reference', r.reference, 'cohort_id', r.cohort_id, 'customer_id', r.customer_id, 'from', r.status));
end $$;

create or replace function ops.fn_cohort_transition(p_id uuid, p_to ops.cohort_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c ops.cohorts;
  v_ok boolean;
begin
  select * into c from ops.cohorts where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Cohort not found.'); end if;
  perform core.require_permission('training.manage', c.business_unit_id);
  v_ok := (c.status, p_to) in (('draft', 'open'), ('draft', 'cancelled'), ('open', 'closed'), ('closed', 'open'), ('open', 'running'),
    ('closed', 'running'), ('running', 'completed'), ('open', 'cancelled'), ('closed', 'cancelled'));
  if not v_ok then perform core.raise_error('INVALID_TRANSITION', format('A cohort cannot go from %s to %s.', c.status, p_to)); end if;
  if p_to = 'open' and not exists (select 1 from ops.programmes p where p.id = c.programme_id and p.status = 'published') then
    perform core.raise_error('VALIDATION_FAILED', 'Publish the programme before opening registration.');
  end if;
  update ops.cohorts set status = p_to where id = c.id;
  insert into ops.cohort_status_history (cohort_id, from_status, to_status, actor_id) values (c.id, c.status, p_to, auth.uid());
  perform core.fn_emit_event('training.cohort.' || p_to::text, 'cohort', c.id, c.business_unit_id, jsonb_build_object('from', c.status));
end $$;

create or replace function ops.fn_programme_transition(p_id uuid, p_to ops.programme_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p ops.programmes;
begin
  select * into p from ops.programmes where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Programme not found.'); end if;
  perform core.require_permission('training.manage', p.business_unit_id);
  if (p.status, p_to) not in (('draft', 'published'), ('published', 'draft'), ('published', 'archived'), ('draft', 'archived'), ('archived', 'draft')) then
    perform core.raise_error('INVALID_TRANSITION', format('A programme cannot go from %s to %s.', p.status, p_to));
  end if;
  update ops.programmes set status = p_to where id = p.id;
  insert into ops.programme_status_history (programme_id, from_status, to_status, actor_id) values (p.id, p.status, p_to, auth.uid());
  perform core.fn_emit_event('training.programme.' || p_to::text, 'programme', p.id, p.business_unit_id, '{}');
end $$;

-- ---------------------------------------------------------------- staff: programmes and cohorts
create or replace function ops.fn_save_programme(p_id uuid, p_unit uuid, p_slug text, p_title text, p_summary text,
  p_kind ops.programme_kind default 'training') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_unit uuid;
begin
  if p_id is null then
    perform core.require_permission('training.manage', p_unit);
    insert into ops.programmes (business_unit_id, kind, slug, title, summary, created_by)
    values (p_unit, p_kind, lower(trim(p_slug)), trim(p_title), coalesce(trim(p_summary), ''), auth.uid())
    returning id into v_id;
    insert into ops.programme_status_history (programme_id, from_status, to_status, actor_id) values (v_id, null, 'draft', auth.uid());
  else
    select business_unit_id into v_unit from ops.programmes where id = p_id for update;
    if v_unit is null then perform core.raise_error('NOT_FOUND', 'Programme not found.'); end if;
    perform core.require_permission('training.manage', v_unit);
    update ops.programmes set slug = lower(trim(p_slug)), title = trim(p_title), summary = coalesce(trim(p_summary), ''), kind = p_kind
    where id = p_id;
  end if;
  perform audit.fn_log(case when p_id is null then 'programme.created' else 'programme.updated' end, 'programme', v_id, coalesce(v_unit, p_unit), '{}');
  return v_id;
end $$;

create or replace function ops.fn_save_cohort(p_id uuid, p_programme uuid, p_name text, p_starts_on date, p_ends_on date,
  p_schedule text, p_location text, p_capacity int, p_fee_kobo bigint, p_closes_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_unit uuid;
  v_taken int;
begin
  if p_id is null then
    select business_unit_id into v_unit from ops.programmes where id = p_programme;
    if v_unit is null then perform core.raise_error('NOT_FOUND', 'Programme not found.'); end if;
    perform core.require_permission('training.manage', v_unit);
    insert into ops.cohorts (programme_id, business_unit_id, name, starts_on, ends_on, schedule, location, capacity, fee_kobo,
      registration_closes_at, created_by)
    values (p_programme, v_unit, trim(p_name), p_starts_on, p_ends_on, coalesce(trim(p_schedule), ''), coalesce(trim(p_location), ''),
      p_capacity, p_fee_kobo, p_closes_at, auth.uid())
    returning id into v_id;
    insert into ops.cohort_status_history (cohort_id, from_status, to_status, actor_id) values (v_id, null, 'draft', auth.uid());
  else
    select business_unit_id into v_unit from ops.cohorts where id = p_id for update;
    if v_unit is null then perform core.raise_error('NOT_FOUND', 'Cohort not found.'); end if;
    perform core.require_permission('training.manage', v_unit);
    v_taken := ops.seats_taken(p_id);
    if p_capacity < v_taken then
      perform core.raise_error('VALIDATION_FAILED', format('%s seats are already taken. Capacity cannot go below that.', v_taken));
    end if;
    update ops.cohorts set name = trim(p_name), starts_on = p_starts_on, ends_on = p_ends_on, schedule = coalesce(trim(p_schedule), ''),
      location = coalesce(trim(p_location), ''), capacity = p_capacity, fee_kobo = p_fee_kobo, registration_closes_at = p_closes_at
    where id = p_id;
  end if;
  perform audit.fn_log(case when p_id is null then 'cohort.created' else 'cohort.updated' end, 'cohort', v_id, v_unit,
    jsonb_build_object('capacity', p_capacity, 'fee_kobo', p_fee_kobo));
  return v_id;
end $$;

-- ---------------------------------------------------------------- public: open cohorts and registration
create or replace function ops.fn_public_cohorts() returns table (
  cohort_id uuid, programme_slug text, programme_title text, programme_summary text, cohort_name text, starts_on date, ends_on date,
  schedule text, location text, fee_kobo bigint, currency char(3), seats_left int, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, p.slug, p.title, p.summary, c.name, c.starts_on, c.ends_on, c.schedule, c.location, c.fee_kobo, c.currency,
         greatest(c.capacity - ops.seats_taken(c.id), 0), c.registration_closes_at
  from ops.cohorts c join ops.programmes p on p.id = c.programme_id
  join core.business_units u on u.id = c.business_unit_id and u.status = 'active'
  where p.status = 'published' and c.status = 'open'
    and c.starts_on >= (now() at time zone 'Africa/Lagos')::date
    and (c.registration_closes_at is null or c.registration_closes_at > now())
  order by c.starts_on, p.title
$$;

-- One customer per person per intake. A signed-in customer is matched through their account; nobody else automatically.
create or replace function crm.fn_customer_for_intake(p_full_name text, p_email text, p_phone_e164 text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid;
  v_email text := lower(nullif(trim(p_email), ''));
  v_user uuid := auth.uid();
begin
  if v_user is not null then
    select c.id into v_customer from crm.customers c where c.user_id = v_user and c.merged_into_id is null;
    if v_customer is not null then return v_customer; end if;
  end if;
  insert into crm.customers (user_id, full_name, email, phone_e164, created_by)
  values (v_user, trim(p_full_name), v_email, nullif(p_phone_e164, ''), v_user)
  returning id into v_customer;
  insert into crm.duplicate_candidates (customer_id, possible_duplicate_id, reason)
  select v_customer, c.id, case when c.email = v_email then 'same_email' else 'same_phone' end
  from crm.customers c
  where c.id <> v_customer and c.merged_into_id is null and (c.email = v_email or c.phone_e164 = nullif(p_phone_e164, ''))
  on conflict do nothing;
  return v_customer;
end $$;

create or replace function ops.fn_register_for_cohort(p_cohort uuid, p_full_name text, p_email text, p_phone_e164 text, p_idempotency_key uuid)
returns table (registration_id uuid, reference text, status ops.registration_status, invoice_id uuid, hold_expires_at timestamptz, created boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  c ops.cohorts;
  v_email text := lower(nullif(trim(p_email), ''));
  v_customer uuid;
  v_status ops.registration_status;
  v_hold timestamptz;
  v_id uuid;
  v_ref text;
  v_order uuid;
  v_invoice uuid;
  v_prefix text;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED', 'Missing idempotency key.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:' || p_idempotency_key::text, 0));
  return query select r.id, r.reference, r.status, r.invoice_id, r.hold_expires_at, false from ops.registrations r where r.idempotency_key = p_idempotency_key;
  if found then return; end if;

  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform core.raise_error('VALIDATION_FAILED', 'Enter a valid email address so we can send your confirmation.');
  end if;
  if char_length(trim(coalesce(p_full_name, ''))) < 2 then perform core.raise_error('VALIDATION_FAILED', 'Enter your full name.'); end if;

  -- The cohort row lock serialises every registration for this cohort: capacity can never be oversold.
  select * into c from ops.cohorts where id = p_cohort for update;
  if not found or c.status <> 'open'
     or not exists (select 1 from ops.programmes p where p.id = c.programme_id and p.status = 'published') then
    perform core.raise_error('NOT_FOUND', 'This cohort is not taking registrations.');
  end if;
  if c.starts_on < (now() at time zone 'Africa/Lagos')::date or (c.registration_closes_at is not null and c.registration_closes_at <= now()) then
    perform core.raise_error('VALIDATION_FAILED', 'Registration for this cohort has closed.');
  end if;
  if exists (select 1 from ops.registrations r join crm.customers cu on cu.id = r.customer_id
             where r.cohort_id = c.id and cu.email = v_email
               and (r.status in ('confirmed', 'awaiting_review', 'waitlisted') or (r.status in ('held', 'offered') and r.hold_expires_at > now()))) then
    perform core.raise_error('DUPLICATE_APPLICATION', 'You are already registered for this cohort. Check your email for the details.');
  end if;

  v_customer := crm.fn_customer_for_intake(p_full_name, v_email, p_phone_e164);
  if ops.seats_taken(c.id) >= c.capacity then
    v_status := 'waitlisted';
  elsif c.fee_kobo = 0 then
    v_status := 'confirmed';
  else
    v_status := 'held';
    v_hold := now() + interval '30 minutes';
  end if;

  select reference_prefix into v_prefix from core.business_units where id = c.business_unit_id;
  for attempt in 1 .. 8 loop
    v_ref := v_prefix || '-' || core.random_code(5);
    begin
      insert into ops.registrations (reference, cohort_id, business_unit_id, customer_id, status, hold_expires_at, idempotency_key, confirmed_at)
      values (v_ref, c.id, c.business_unit_id, v_customer, v_status, v_hold, p_idempotency_key, case when v_status = 'confirmed' then now() end)
      returning id into v_id;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into ops.registration_status_history (registration_id, from_status, to_status, actor_id) values (v_id, null, v_status, auth.uid());

  if v_status = 'held' then
    v_order := fin.fn_create_order(c.business_unit_id, v_customer, 'Training: ' || c.name, 'training_registration', v_id, c.currency);
    v_invoice := fin.fn_issue_invoice(v_order, 'full', c.fee_kobo, v_hold);
    update ops.registrations set order_id = v_order, invoice_id = v_invoice where id = v_id;
  end if;

  perform core.fn_emit_event('training.registration.created', 'registration', v_id, c.business_unit_id,
    jsonb_build_object('reference', v_ref, 'cohort_id', c.id, 'customer_id', v_customer, 'status', v_status), 1,
    case when auth.uid() is null then 'guest' else 'user' end);
  if v_status = 'confirmed' then
    perform core.fn_emit_event('training.registration.confirmed', 'registration', v_id, c.business_unit_id,
      jsonb_build_object('reference', v_ref, 'cohort_id', c.id, 'customer_id', v_customer));
  end if;
  return query select v_id, v_ref, v_status, v_invoice, v_hold, true;
end $$;

-- ---------------------------------------------------------------- payment hooks (run inside the payment transaction)
create or replace function ops.tg_registration_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r ops.registrations;
  c ops.cohorts;
  v_outstanding bigint;
begin
  select * into r from ops.registrations where invoice_id = new.invoice_id for update;
  if not found or r.status = 'confirmed' then return new; end if;
  select b.outstanding_kobo into v_outstanding from fin.invoice_balance b where b.invoice_id = new.invoice_id;
  if coalesce(v_outstanding, 1) > 0 then return new; end if;
  select * into c from ops.cohorts where id = r.cohort_id for update;
  if r.status in ('held', 'awaiting_review', 'offered')
     or (r.status = 'expired' and ops.seats_taken(c.id) < c.capacity and c.status in ('open', 'closed', 'running')) then
    perform ops.fn_registration_transition(r.id, 'confirmed', 'Paid in full');
  else
    -- Paid after the hold ran out and the cohort filled, or after cancelling: staff decide (seat or refund).
    perform core.fn_emit_event('training.registration.paid_without_seat', 'registration', r.id, r.business_unit_id,
      jsonb_build_object('reference', r.reference, 'cohort_id', r.cohort_id, 'invoice_id', r.invoice_id));
  end if;
  return new;
end $$;
create trigger payment_allocations_registration after insert on fin.payment_allocations
  for each row execute function ops.tg_registration_paid();

-- A receipt keeps the seat while staff check the bank; a declined receipt gives the customer 24 hours to try again.
create or replace function ops.tg_registration_transfer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r ops.registrations;
begin
  select * into r from ops.registrations where invoice_id = new.invoice_id for update;
  if not found then return new; end if;
  if tg_op = 'INSERT' and r.status in ('held', 'offered') then
    perform ops.fn_registration_transition(r.id, 'awaiting_review', 'Receipt uploaded');
  elsif tg_op = 'UPDATE' and new.status = 'rejected' and old.status = 'submitted' and r.status = 'awaiting_review'
        and not exists (select 1 from fin.bank_transfers t where t.invoice_id = new.invoice_id and t.status = 'submitted' and t.id <> new.id) then
    perform ops.fn_registration_transition(r.id, 'held', 'Receipt not confirmed', now() + interval '24 hours');
  end if;
  return new;
end $$;
create trigger bank_transfers_registration after insert or update of status on fin.bank_transfers
  for each row execute function ops.tg_registration_transfer();

-- ---------------------------------------------------------------- sweep: expire holds, offer freed seats (TRN-003)
create or replace function ops.fn_sweep_registrations() returns table (registration_id uuid, outcome text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  r record;
  c ops.cohorts;
  w ops.registrations;
  v_order uuid;
  v_invoice uuid;
  v_hold timestamptz;
begin
  for r in select x.id from ops.registrations x where x.status in ('held', 'offered') and x.hold_expires_at <= now() order by x.hold_expires_at for update skip locked loop
    perform ops.fn_registration_transition(r.id, 'expired', 'Hold ran out');
    registration_id := r.id; outcome := 'expired'; return next;
  end loop;

  for c in select * from ops.cohorts x where x.status = 'open' and x.starts_on >= (now() at time zone 'Africa/Lagos')::date
             and exists (select 1 from ops.registrations y where y.cohort_id = x.id and y.status = 'waitlisted') for update skip locked loop
    while ops.seats_taken(c.id) < c.capacity loop
      select * into w from ops.registrations y where y.cohort_id = c.id and y.status = 'waitlisted' order by y.created_at, y.id limit 1 for update;
      exit when not found;
      if c.fee_kobo = 0 then
        perform ops.fn_registration_transition(w.id, 'offered', 'Seat freed', now() + interval '24 hours');
        perform ops.fn_registration_transition(w.id, 'confirmed', 'Free cohort');
        registration_id := w.id; outcome := 'confirmed'; return next;
      else
        v_hold := now() + interval '24 hours';
        perform ops.fn_registration_transition(w.id, 'offered', 'Seat freed', v_hold);
        v_order := fin.fn_create_order(c.business_unit_id, w.customer_id, 'Training: ' || c.name, 'training_registration', w.id, c.currency);
        v_invoice := fin.fn_issue_invoice(v_order, 'full', c.fee_kobo, v_hold);
        update ops.registrations set order_id = v_order, invoice_id = v_invoice where id = w.id;
        registration_id := w.id; outcome := 'offered'; return next;
      end if;
    end loop;
  end loop;
end $$;

-- Staff cancel a registration (frees the seat; any payment is handled as a refund in Finance).
create or replace function ops.fn_cancel_registration(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
begin
  select business_unit_id into v_unit from ops.registrations where id = p_id;
  if v_unit is null then perform core.raise_error('NOT_FOUND', 'Registration not found.'); end if;
  perform core.require_permission('training.manage', v_unit);
  if char_length(trim(coalesce(p_reason, ''))) < 3 then perform core.raise_error('VALIDATION_FAILED', 'Say why, for the record.'); end if;
  perform ops.fn_registration_transition(p_id, 'cancelled', trim(p_reason));
  perform audit.fn_log('registration.cancelled', 'registration', p_id, v_unit, '{}');
end $$;

-- For the pay page: what this invoice holds (guest reads go through the server after the token check).
create or replace function ops.fn_registration_for_invoice(p_invoice uuid)
returns table (reference text, status ops.registration_status, hold_expires_at timestamptz, cohort_name text, programme_title text, starts_on date)
language sql stable security definer set search_path = '' as $$
  select r.reference, r.status, r.hold_expires_at, c.name, p.title, c.starts_on
  from ops.registrations r join ops.cohorts c on c.id = r.cohort_id join ops.programmes p on p.id = c.programme_id
  where r.invoice_id = p_invoice
$$;

-- ---------------------------------------------------------------- notification rules (D-035)
insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('training.registration.created', 'training', 'normal', 'permission', 'training.manage', 'New registration. {unit}.', 'Reference {reference}.', '/admin/training'),
  ('training.registration.paid_without_seat', 'payment', 'critical', 'permission', 'finance.read', 'Paid but the cohort is full. {unit}.', 'Decide on a seat or a refund for {reference}.', '/admin/training'),
  ('training.registration.confirmed', 'training', 'high', 'customer', null, 'You are registered. {unit}.', 'Reference {reference}. See you there.', '/account/notifications'),
  ('training.registration.offered', 'training', 'high', 'customer', null, 'A seat opened for you. {unit}.', 'Pay within 24 hours to keep it.', '/account/notifications');

-- ---------------------------------------------------------------- grants
revoke execute on function ops.fn_registration_transition(uuid, ops.registration_status, text, timestamptz), ops.fn_cohort_transition(uuid, ops.cohort_status),
  ops.fn_programme_transition(uuid, ops.programme_status), ops.fn_save_programme(uuid, uuid, text, text, text, ops.programme_kind),
  ops.fn_save_cohort(uuid, uuid, text, date, date, text, text, int, bigint, timestamptz), ops.fn_public_cohorts(),
  crm.fn_customer_for_intake(text, text, text), ops.fn_register_for_cohort(uuid, text, text, text, uuid), ops.fn_sweep_registrations(),
  ops.fn_cancel_registration(uuid, text), ops.fn_registration_for_invoice(uuid) from public;
grant execute on function ops.fn_cohort_transition(uuid, ops.cohort_status), ops.fn_programme_transition(uuid, ops.programme_status),
  ops.fn_save_programme(uuid, uuid, text, text, text, ops.programme_kind), ops.fn_save_cohort(uuid, uuid, text, date, date, text, text, int, bigint, timestamptz),
  ops.fn_cancel_registration(uuid, text) to authenticated, service_role;
grant execute on function ops.fn_public_cohorts() to anon, authenticated, service_role;
grant execute on function ops.fn_registration_transition(uuid, ops.registration_status, text, timestamptz), crm.fn_customer_for_intake(text, text, text),
  ops.fn_register_for_cohort(uuid, text, text, text, uuid), ops.fn_sweep_registrations(), ops.fn_registration_for_invoice(uuid) to service_role;
grant usage on schema ops to anon;
