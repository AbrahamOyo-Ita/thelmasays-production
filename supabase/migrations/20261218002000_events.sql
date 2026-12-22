-- EVT-001..009, EVT-101..105: events, ticket types, 10 minute holds with row locks (zero oversell), orders with
-- several attendees, opaque QR tokens stored only as hashes, promo codes, and one-time admission at the door.

create schema if not exists evt;
grant usage on schema evt to anon, authenticated, service_role;

create type evt.event_status as enum ('draft', 'published', 'cancelled', 'completed');
create type evt.order_status as enum ('reserved', 'awaiting_review', 'confirmed', 'expired', 'cancelled');
create type evt.ticket_status as enum ('reserved', 'valid', 'used', 'cancelled', 'refunded');

create or replace function evt.can_manage(p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select core.auth_has_permission('events.manage', p_unit) $$;
create or replace function evt.can_check_in(p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission('events.checkin', p_unit) or core.auth_has_permission('events.manage', p_unit)
$$;
grant execute on function evt.can_manage(uuid), evt.can_check_in(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- events (EVT-001)
create table evt.events (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  name text not null check (char_length(btrim(name)) between 3 and 120),
  theme text not null default '' check (char_length(theme) <= 200),
  summary text not null default '' check (char_length(summary) <= 1000),
  venue text not null default '' check (char_length(venue) <= 200),
  address text not null default '' check (char_length(address) <= 300),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  sales_open_at timestamptz,
  sales_close_at timestamptz,
  capacity int not null check (capacity between 1 and 100000),
  policies text not null default '' check (char_length(policies) <= 3000),
  status evt.event_status not null default 'draft',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (sales_close_at is null or sales_open_at is null or sales_close_at > sales_open_at)
);
create trigger events_updated before update on evt.events for each row execute function core.tg_set_updated_at();

create table evt.event_status_history (
  id uuid primary key default core.uuid_v7(),
  event_id uuid not null references evt.events (id),
  from_status evt.event_status,
  to_status evt.event_status not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- ticket types (EVT-002)
create table evt.ticket_types (
  id uuid primary key default core.uuid_v7(),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null default '' check (char_length(description) <= 300),
  price_kobo bigint not null check (price_kobo >= 0),
  currency char(3) not null default 'NGN',
  quantity int not null check (quantity between 0 and 100000),
  per_order_limit int not null default 10 check (per_order_limit between 1 and 20),
  sales_start_at timestamptz,
  sales_end_at timestamptz,
  visibility text not null default 'public' check (visibility in ('public', 'code')),
  -- Code-only types are unlocked by a code; only its hash is kept.
  access_code_hash bytea check (access_code_hash is null or octet_length(access_code_hash) = 32),
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (visibility = 'public' or access_code_hash is not null)
);
create index ticket_types_event_idx on evt.ticket_types (event_id, position);

-- ---------------------------------------------------------------- promo codes (EVT-008)
create table evt.promo_codes (
  id uuid primary key default core.uuid_v7(),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  code text not null check (code ~ '^[A-Z0-9-]{3,24}$'),
  kind text not null check (kind in ('fixed', 'percent')),
  amount bigint not null check (amount > 0),
  max_uses int check (max_uses is null or max_uses > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (event_id, code),
  check (kind = 'fixed' or amount between 1 and 100)
);

-- ---------------------------------------------------------------- orders, attendees, tickets (EVT-003, EVT-004)
create table evt.orders (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^[A-Z]{2,3}-[2-9A-Z]{5}$'),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  email text not null,
  status evt.order_status not null default 'reserved',
  expires_at timestamptz,
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  discount_kobo bigint not null default 0 check (discount_kobo >= 0),
  total_kobo bigint not null check (total_kobo >= 0),
  currency char(3) not null default 'NGN',
  promo_code_id uuid references evt.promo_codes (id),
  invoice_id uuid unique references fin.invoices (id),
  idempotency_key uuid unique,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_kobo = subtotal_kobo - discount_kobo),
  check (status <> 'reserved' or expires_at is not null)
);
create index orders_event_idx on evt.orders (event_id, status);
create trigger orders_updated before update on evt.orders for each row execute function core.tg_set_updated_at();

create table evt.order_transitions (
  from_status evt.order_status not null,
  to_status evt.order_status not null,
  primary key (from_status, to_status)
);
insert into evt.order_transitions values
  ('reserved', 'awaiting_review'), ('reserved', 'confirmed'), ('reserved', 'expired'), ('reserved', 'cancelled'),
  ('awaiting_review', 'confirmed'), ('awaiting_review', 'reserved'), ('awaiting_review', 'cancelled'),
  ('expired', 'confirmed'), ('confirmed', 'cancelled');

create table evt.order_status_history (
  id uuid primary key default core.uuid_v7(),
  order_id uuid not null references evt.orders (id),
  from_status evt.order_status,
  to_status evt.order_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create table evt.event_attendees (
  id uuid primary key default core.uuid_v7(),
  order_id uuid not null references evt.orders (id),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now()
);

create table evt.tickets (
  id uuid primary key default core.uuid_v7(),
  attendee_id uuid not null references evt.event_attendees (id),
  order_id uuid not null references evt.orders (id),
  ticket_type_id uuid not null references evt.ticket_types (id),
  event_id uuid not null references evt.events (id),
  business_unit_id uuid not null references core.business_units (id),
  -- EVT-005: the QR carries a random 128-bit token; only its SHA-256 is stored. Set when the ticket is sent.
  token_hash bytea unique check (token_hash is null or octet_length(token_hash) = 32),
  status evt.ticket_status not null default 'reserved',
  issued_at timestamptz,
  used_at timestamptz,
  used_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  check (status <> 'used' or used_at is not null)
);
create index tickets_type_idx on evt.tickets (ticket_type_id, status);
create index tickets_event_idx on evt.tickets (event_id, status);
create index tickets_order_idx on evt.tickets (order_id);

create table evt.ticket_transitions (
  from_status evt.ticket_status not null,
  to_status evt.ticket_status not null,
  primary key (from_status, to_status)
);
insert into evt.ticket_transitions values
  ('reserved', 'valid'), ('reserved', 'cancelled'), ('valid', 'used'), ('valid', 'cancelled'), ('valid', 'refunded');

create table evt.ticket_status_history (
  id uuid primary key default core.uuid_v7(),
  ticket_id uuid not null references evt.tickets (id),
  from_status evt.ticket_status,
  to_status evt.ticket_status not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create trigger event_status_audit after insert on evt.event_status_history
  for each row execute function audit.tg_status_history('event', 'event', 'event_id', 'evt.events');
create trigger order_status_audit after insert on evt.order_status_history
  for each row execute function audit.tg_status_history('ticket_order', 'ticket_order', 'order_id', 'evt.orders');

-- ---------------------------------------------------------------- stock
-- A ticket holds stock when it is valid or used, or reserved on an order that is waiting for staff or still in its hold.
create or replace function evt.holds_stock(p_ticket_status evt.ticket_status, p_order_status evt.order_status, p_expires timestamptz)
returns boolean language sql immutable as $$
  select p_ticket_status in ('valid', 'used')
      or (p_ticket_status = 'reserved' and (p_order_status = 'awaiting_review' or (p_order_status = 'reserved' and p_expires > now())))
$$;

create or replace function evt.sold(p_ticket_type uuid, p_except_order uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from evt.tickets t join evt.orders o on o.id = t.order_id
  where t.ticket_type_id = p_ticket_type and o.id is distinct from p_except_order and evt.holds_stock(t.status, o.status, o.expires_at)
$$;

create or replace function evt.event_sold(p_event uuid, p_except_order uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from evt.tickets t join evt.orders o on o.id = t.order_id
  where t.event_id = p_event and o.id is distinct from p_except_order and evt.holds_stock(t.status, o.status, o.expires_at)
$$;

-- Would this order still fit if it were confirmed now? (late payment after the hold ran out)
create or replace function evt.order_fits(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from (select ticket_type_id, count(*) as n from evt.tickets where order_id = p_order group by ticket_type_id) x
    join evt.ticket_types tt on tt.id = x.ticket_type_id
    where evt.sold(tt.id, p_order) + x.n > tt.quantity
  ) and (
    select evt.event_sold(o.event_id, o.id) + (select count(*) from evt.tickets where order_id = o.id) <= e.capacity
    from evt.orders o join evt.events e on e.id = o.event_id where o.id = p_order
  )
$$;

-- ---------------------------------------------------------------- transitions
create or replace function evt.fn_ticket_transition(p_id uuid, p_to evt.ticket_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t evt.tickets;
begin
  select * into t from evt.tickets where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Ticket not found.'); end if;
  if not exists (select 1 from evt.ticket_transitions x where x.from_status = t.status and x.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('A ticket cannot go from %s to %s.', t.status, p_to));
  end if;
  update evt.tickets set status = p_to, used_at = case when p_to = 'used' then now() else used_at end,
    used_by = case when p_to = 'used' then auth.uid() else used_by end
  where id = t.id;
  insert into evt.ticket_status_history (ticket_id, from_status, to_status, actor_id) values (t.id, t.status, p_to, auth.uid());
  perform core.fn_emit_event('events.ticket.' || p_to::text, 'ticket', t.id, t.business_unit_id, jsonb_build_object('order_id', t.order_id, 'event_id', t.event_id));
end $$;

create or replace function evt.fn_order_transition(p_id uuid, p_to evt.order_status, p_note text default null, p_expires timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o evt.orders;
  t record;
begin
  select * into o from evt.orders where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Order not found.'); end if;
  if not exists (select 1 from evt.order_transitions x where x.from_status = o.status and x.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('An order cannot go from %s to %s.', o.status, p_to));
  end if;
  update evt.orders set status = p_to,
    expires_at = case when p_to = 'reserved' then coalesce(p_expires, now() + interval '10 minutes') when p_to = 'awaiting_review' then null else expires_at end,
    confirmed_at = case when p_to = 'confirmed' then now() else confirmed_at end
  where id = o.id;
  insert into evt.order_status_history (order_id, from_status, to_status, note, actor_id) values (o.id, o.status, p_to, p_note, auth.uid());
  for t in select id, status from evt.tickets where order_id = o.id loop
    if p_to = 'confirmed' and t.status = 'reserved' then perform evt.fn_ticket_transition(t.id, 'valid');
    elsif p_to in ('expired', 'cancelled') and t.status in ('reserved', 'valid') then perform evt.fn_ticket_transition(t.id, 'cancelled');
    end if;
  end loop;
  perform core.fn_emit_event('events.order.' || p_to::text, 'ticket_order', o.id, o.business_unit_id,
    jsonb_build_object('reference', o.reference, 'event_id', o.event_id, 'customer_id', o.customer_id, 'invoice_id', o.invoice_id));
end $$;

-- ---------------------------------------------------------------- staff setup
create or replace function evt.fn_save_event(p_id uuid, p_unit uuid, p_slug text, p_name text, p_theme text, p_summary text, p_venue text,
  p_address text, p_starts_at timestamptz, p_ends_at timestamptz, p_sales_open_at timestamptz, p_sales_close_at timestamptz, p_capacity int, p_policies text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid := coalesce((select business_unit_id from evt.events where id = p_id), p_unit);
  v_id uuid;
begin
  perform core.require_permission('events.manage', v_unit);
  if p_ends_at is null or p_starts_at is null or p_ends_at <= p_starts_at then perform core.raise_error('VALIDATION_FAILED', 'The event must end after it starts.'); end if;
  if p_capacity is null or p_capacity < 1 then perform core.raise_error('VALIDATION_FAILED', 'Capacity must be at least 1.'); end if;
  if p_id is not null and p_capacity < evt.event_sold(p_id) then
    perform core.raise_error('VALIDATION_FAILED', 'Capacity cannot go below tickets already sold or held.');
  end if;
  if p_id is null then
    insert into evt.events (business_unit_id, slug, name, theme, summary, venue, address, starts_at, ends_at, sales_open_at, sales_close_at, capacity, policies, created_by)
    values (v_unit, lower(btrim(p_slug)), btrim(p_name), btrim(coalesce(p_theme, '')), btrim(coalesce(p_summary, '')), btrim(coalesce(p_venue, '')),
      btrim(coalesce(p_address, '')), p_starts_at, p_ends_at, p_sales_open_at, p_sales_close_at, p_capacity, btrim(coalesce(p_policies, '')), auth.uid())
    returning id into v_id;
    insert into evt.event_status_history (event_id, from_status, to_status, actor_id) values (v_id, null, 'draft', auth.uid());
  else
    update evt.events set slug = lower(btrim(p_slug)), name = btrim(p_name), theme = btrim(coalesce(p_theme, '')), summary = btrim(coalesce(p_summary, '')),
      venue = btrim(coalesce(p_venue, '')), address = btrim(coalesce(p_address, '')), starts_at = p_starts_at, ends_at = p_ends_at,
      sales_open_at = p_sales_open_at, sales_close_at = p_sales_close_at, capacity = p_capacity, policies = btrim(coalesce(p_policies, ''))
    where id = p_id returning id into v_id;
  end if;
  perform audit.fn_log(case when p_id is null then 'event.created' else 'event.updated' end, 'event', v_id, v_unit, '{}');
  return v_id;
end $$;

create or replace function evt.fn_event_transition(p_id uuid, p_to evt.event_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e evt.events;
begin
  select * into e from evt.events where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  perform core.require_permission('events.manage', e.business_unit_id);
  if (e.status, p_to) not in (('draft', 'published'), ('published', 'draft'), ('draft', 'cancelled'), ('published', 'cancelled'), ('published', 'completed')) then
    perform core.raise_error('INVALID_TRANSITION', format('An event cannot go from %s to %s.', e.status, p_to));
  end if;
  if p_to = 'draft' and evt.event_sold(e.id) > 0 then
    perform core.raise_error('VALIDATION_FAILED', 'Tickets are already sold. Cancel the event instead, and refund buyers.');
  end if;
  if p_to = 'published' and not exists (select 1 from evt.ticket_types where event_id = e.id and active) then
    perform core.raise_error('VALIDATION_FAILED', 'Add at least one ticket type before publishing.');
  end if;
  update evt.events set status = p_to where id = e.id;
  insert into evt.event_status_history (event_id, from_status, to_status, actor_id) values (e.id, e.status, p_to, auth.uid());
  perform core.fn_emit_event('events.event.' || p_to::text, 'event', e.id, e.business_unit_id, '{}');
end $$;

create or replace function evt.fn_save_ticket_type(p_id uuid, p_event uuid, p_name text, p_description text, p_price_kobo bigint, p_quantity int,
  p_per_order_limit int, p_sales_start_at timestamptz, p_sales_end_at timestamptz, p_visibility text, p_access_code text, p_position int, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  e evt.events;
  v_id uuid;
  v_hash bytea := case when nullif(btrim(p_access_code), '') is null then null
                       else sha256(convert_to(lower(btrim(p_access_code)), 'UTF8')) end;
begin
  select * into e from evt.events where id = coalesce((select event_id from evt.ticket_types where id = p_id), p_event) for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  perform core.require_permission('events.manage', e.business_unit_id);
  if p_price_kobo is null or p_price_kobo < 0 then perform core.raise_error('VALIDATION_FAILED', 'Enter a price of 0 or more.'); end if;
  if p_id is not null then
    perform 1 from evt.ticket_types where id = p_id for update;
    if p_quantity < evt.sold(p_id) then perform core.raise_error('VALIDATION_FAILED', 'Quantity cannot go below tickets already sold or held.'); end if;
    if p_price_kobo <> (select price_kobo from evt.ticket_types where id = p_id) and evt.sold(p_id) > 0 then
      perform core.raise_error('VALIDATION_FAILED', 'The price is locked once tickets are sold. Add a new ticket type instead.');
    end if;
  end if;
  if p_visibility = 'code' and v_hash is null and (p_id is null or (select access_code_hash from evt.ticket_types where id = p_id) is null) then
    perform core.raise_error('VALIDATION_FAILED', 'Code-only tickets need an access code.');
  end if;
  if p_id is null then
    insert into evt.ticket_types (event_id, business_unit_id, name, description, price_kobo, quantity, per_order_limit, sales_start_at, sales_end_at,
      visibility, access_code_hash, position, active)
    values (e.id, e.business_unit_id, btrim(p_name), btrim(coalesce(p_description, '')), p_price_kobo, p_quantity, coalesce(p_per_order_limit, 10),
      p_sales_start_at, p_sales_end_at, coalesce(p_visibility, 'public'), case when p_visibility = 'code' then v_hash end, coalesce(p_position, 0), coalesce(p_active, true))
    returning id into v_id;
  else
    update evt.ticket_types set name = btrim(p_name), description = btrim(coalesce(p_description, '')), price_kobo = p_price_kobo, quantity = p_quantity,
      per_order_limit = coalesce(p_per_order_limit, 10), sales_start_at = p_sales_start_at, sales_end_at = p_sales_end_at,
      visibility = coalesce(p_visibility, 'public'),
      access_code_hash = case when coalesce(p_visibility, 'public') = 'public' then null else coalesce(v_hash, access_code_hash) end,
      position = coalesce(p_position, 0), active = coalesce(p_active, true)
    where id = p_id returning id into v_id;
  end if;
  perform audit.fn_log(case when p_id is null then 'ticket_type.created' else 'ticket_type.updated' end, 'ticket_type', v_id, e.business_unit_id,
    jsonb_build_object('price_kobo', p_price_kobo, 'quantity', p_quantity));
  return v_id;
end $$;

create or replace function evt.fn_save_promo_code(p_event uuid, p_code text, p_kind text, p_amount bigint, p_max_uses int, p_starts_at timestamptz, p_ends_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  e evt.events;
  v_id uuid;
begin
  select * into e from evt.events where id = p_event;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  perform core.require_permission('events.manage', e.business_unit_id);
  if upper(btrim(coalesce(p_code, ''))) !~ '^[A-Z0-9-]{3,24}$' then perform core.raise_error('VALIDATION_FAILED', 'Codes are 3 to 24 letters, numbers or hyphens.'); end if;
  if p_kind = 'percent' and (p_amount < 1 or p_amount > 100) then perform core.raise_error('VALIDATION_FAILED', 'A percentage is from 1 to 100.'); end if;
  insert into evt.promo_codes (event_id, business_unit_id, code, kind, amount, max_uses, starts_at, ends_at)
  values (e.id, e.business_unit_id, upper(btrim(p_code)), p_kind, p_amount, p_max_uses, p_starts_at, p_ends_at) returning id into v_id;
  perform audit.fn_log('promo_code.created', 'promo_code', v_id, e.business_unit_id, jsonb_build_object('kind', p_kind, 'amount', p_amount));
  return v_id;
exception when unique_violation then
  perform core.raise_error('VALIDATION_FAILED', 'That code already exists for this event.');
  return null;
end $$;

-- ---------------------------------------------------------------- checkout (EVT-003, EVT-004, EVT-007, EVT-008)
-- p_items: [{"ticket_type_id": "...", "attendees": [{"name": "...", "email": "..."}]}]. Prices come from the ticket types.
create or replace function evt.fn_reserve_tickets(p_event uuid, p_buyer_name text, p_email text, p_phone_e164 text, p_items jsonb,
  p_access_code text, p_promo text, p_idempotency_key uuid)
returns table (order_id uuid, reference text, status evt.order_status, invoice_id uuid, expires_at timestamptz, total_kobo bigint, created boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  e evt.events;
  tt evt.ticket_types;
  it jsonb;
  att jsonb;
  pc evt.promo_codes;
  v_email text := lower(nullif(btrim(p_email), ''));
  v_code_hash bytea := case when nullif(btrim(p_access_code), '') is null then null else sha256(convert_to(lower(btrim(p_access_code)), 'UTF8')) end;
  v_n int;
  v_total_n int := 0;
  v_subtotal bigint := 0;
  v_discount bigint := 0;
  v_customer uuid;
  v_prefix text;
  v_ref text;
  v_id uuid;
  v_attendee uuid;
  v_order uuid;
  v_invoice uuid;
  v_expires timestamptz := now() + interval '10 minutes';
begin
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('tickets:' || p_idempotency_key::text, 0));
    if exists (select 1 from evt.orders o where o.idempotency_key = p_idempotency_key) then
      return query select o.id, o.reference, o.status, o.invoice_id, o.expires_at, o.total_kobo, false from evt.orders o where o.idempotency_key = p_idempotency_key;
      return;
    end if;
  end if;
  -- Lock order: the event row, then its ticket types by id. Every buyer takes locks in the same order, so no deadlocks.
  select * into e from evt.events where id = p_event for update;
  if not found or e.status <> 'published' then perform core.raise_error('NOT_FOUND', 'This event is not selling tickets.'); end if;
  if e.starts_at <= now() or (e.sales_open_at is not null and e.sales_open_at > now()) or (e.sales_close_at is not null and e.sales_close_at <= now()) then
    perform core.raise_error('VALIDATION_FAILED', 'Ticket sales for this event are closed.');
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform core.raise_error('VALIDATION_FAILED', 'Enter a valid email for your tickets.'); end if;
  if char_length(btrim(coalesce(p_buyer_name, ''))) not between 2 and 120 then perform core.raise_error('VALIDATION_FAILED', 'Enter your name.'); end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then perform core.raise_error('VALIDATION_FAILED', 'Choose at least one ticket.'); end if;
  perform 1 from evt.ticket_types where event_id = e.id order by id for update;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into tt from evt.ticket_types where id::text = it ->> 'ticket_type_id' and event_id = e.id;
    if not found or not tt.active then perform core.raise_error('NOT_FOUND', 'That ticket is not on sale.'); end if;
    if (tt.sales_start_at is not null and tt.sales_start_at > now()) or (tt.sales_end_at is not null and tt.sales_end_at <= now()) then
      perform core.raise_error('VALIDATION_FAILED', format('%s tickets are not on sale right now.', tt.name));
    end if;
    if tt.visibility = 'code' and (v_code_hash is null or v_code_hash <> tt.access_code_hash) then
      perform core.raise_error('NOT_FOUND', 'That ticket is not on sale.');
    end if;
    v_n := jsonb_array_length(coalesce(it -> 'attendees', '[]'));
    if v_n < 1 then perform core.raise_error('VALIDATION_FAILED', 'Add a name for each ticket.'); end if;
    if v_n > tt.per_order_limit then perform core.raise_error('VALIDATION_FAILED', format('You can buy up to %s %s tickets in one order.', tt.per_order_limit, tt.name)); end if;
    if evt.sold(tt.id) + v_n > tt.quantity then
      perform core.raise_error('INVENTORY_EXHAUSTED', format('Only %s %s tickets are left.', greatest(tt.quantity - evt.sold(tt.id), 0), tt.name));
    end if;
    v_total_n := v_total_n + v_n;
    v_subtotal := v_subtotal + tt.price_kobo * v_n;
  end loop;
  if v_total_n > 20 then perform core.raise_error('VALIDATION_FAILED', 'One order can hold up to 20 tickets.'); end if;
  if evt.event_sold(e.id) + v_total_n > e.capacity then
    perform core.raise_error('INVENTORY_EXHAUSTED', 'The event is full.');
  end if;

  if nullif(btrim(p_promo), '') is not null then
    select * into pc from evt.promo_codes where event_id = e.id and code = upper(btrim(p_promo)) for update;
    if not found or not pc.active or (pc.starts_at is not null and pc.starts_at > now()) or (pc.ends_at is not null and pc.ends_at <= now())
       or (pc.max_uses is not null and (select count(*) from evt.orders o where o.promo_code_id = pc.id
             and (o.status in ('confirmed', 'awaiting_review') or (o.status = 'reserved' and o.expires_at > now()))) >= pc.max_uses) then
      perform core.raise_error('VALIDATION_FAILED', 'That code is not valid for this event.');
    end if;
    v_discount := least(v_subtotal, case when pc.kind = 'fixed' then pc.amount else (v_subtotal * pc.amount) / 100 end);
  end if;

  v_customer := crm.fn_customer_for_intake(p_buyer_name, v_email, p_phone_e164);
  select reference_prefix into v_prefix from core.business_units where id = e.business_unit_id;
  for attempt in 1 .. 8 loop
    v_ref := v_prefix || '-' || core.random_code(5);
    begin
      insert into evt.orders (reference, event_id, business_unit_id, customer_id, email, status, expires_at, subtotal_kobo, discount_kobo, total_kobo,
        promo_code_id, idempotency_key)
      values (v_ref, e.id, e.business_unit_id, v_customer, v_email, 'reserved', v_expires, v_subtotal, v_discount, v_subtotal - v_discount, pc.id, p_idempotency_key)
      returning id into v_order;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into evt.order_status_history (order_id, from_status, to_status, actor_id) values (v_order, null, 'reserved', auth.uid());

  for it in select * from jsonb_array_elements(p_items) loop
    for att in select * from jsonb_array_elements(it -> 'attendees') loop
      insert into evt.event_attendees (order_id, event_id, business_unit_id, full_name, email)
      values (v_order, e.id, e.business_unit_id, coalesce(nullif(btrim(att ->> 'name'), ''), btrim(p_buyer_name)), lower(nullif(btrim(att ->> 'email'), '')))
      returning id into v_attendee;
      insert into evt.tickets (attendee_id, order_id, ticket_type_id, event_id, business_unit_id)
      values (v_attendee, v_order, (it ->> 'ticket_type_id')::uuid, e.id, e.business_unit_id);
    end loop;
  end loop;

  perform core.fn_emit_event('events.order.created', 'ticket_order', v_order, e.business_unit_id,
    jsonb_build_object('reference', v_ref, 'event_id', e.id, 'customer_id', v_customer, 'tickets', v_total_n));
  if v_subtotal - v_discount = 0 then
    perform evt.fn_order_transition(v_order, 'confirmed', 'Free');
  else
    v_invoice := fin.fn_issue_invoice(fin.fn_create_order(e.business_unit_id, v_customer, 'Tickets: ' || e.name, 'ticket_order', v_order, 'NGN'),
      'full', v_subtotal - v_discount, v_expires);
    update evt.orders set invoice_id = v_invoice where id = v_order;
  end if;
  return query select o.id, o.reference, o.status, o.invoice_id, o.expires_at, o.total_kobo, true from evt.orders o where o.id = v_order;
end $$;

-- Paid in full: confirm. Late money confirms only if the tickets still fit; otherwise staff decide (Critical alert).
create or replace function evt.tg_order_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o evt.orders;
  v_outstanding bigint;
begin
  select * into o from evt.orders where invoice_id = new.invoice_id for update;
  if not found or o.status = 'confirmed' then return new; end if;
  select b.outstanding_kobo into v_outstanding from fin.invoice_balance b where b.invoice_id = new.invoice_id;
  if coalesce(v_outstanding, 1) > 0 then return new; end if;
  perform 1 from evt.events where id = o.event_id for update;
  perform 1 from evt.ticket_types where event_id = o.event_id order by id for update;
  if o.status = 'awaiting_review' or (o.status = 'reserved' and o.expires_at > now())
     or (o.status in ('reserved', 'expired') and evt.order_fits(o.id)) then
    if o.status = 'reserved' and o.expires_at <= now() then
      perform evt.fn_order_transition(o.id, 'confirmed', 'Paid after the hold, tickets still available');
    else
      perform evt.fn_order_transition(o.id, 'confirmed', 'Paid in full');
    end if;
  else
    perform core.fn_emit_event('events.order.paid_without_tickets', 'ticket_order', o.id, o.business_unit_id,
      jsonb_build_object('reference', o.reference, 'event_id', o.event_id, 'invoice_id', o.invoice_id));
  end if;
  return new;
end $$;
create trigger payment_allocations_ticket_order after insert on fin.payment_allocations
  for each row execute function evt.tg_order_paid();

-- A receipt keeps the hold while staff check it; a declined receipt gives 24 hours to try again (same rule as training, D-036).
create or replace function evt.tg_order_transfer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o evt.orders;
begin
  select * into o from evt.orders where invoice_id = new.invoice_id for update;
  if not found then return new; end if;
  if tg_op = 'INSERT' and o.status = 'reserved' and o.expires_at > now() then
    perform evt.fn_order_transition(o.id, 'awaiting_review', 'Receipt uploaded');
  elsif tg_op = 'UPDATE' and new.status = 'rejected' and old.status = 'submitted' and o.status = 'awaiting_review'
        and not exists (select 1 from fin.bank_transfers t where t.invoice_id = new.invoice_id and t.status = 'submitted' and t.id <> new.id) then
    perform evt.fn_order_transition(o.id, 'reserved', 'Receipt not confirmed', now() + interval '24 hours');
  end if;
  return new;
end $$;
create trigger bank_transfers_ticket_order after insert or update of status on fin.bank_transfers
  for each row execute function evt.tg_order_transfer();

create or replace function evt.fn_sweep_orders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count int := 0;
begin
  for v_id in select id from evt.orders where status = 'reserved' and expires_at <= now() order by expires_at limit 500 for update skip locked loop
    perform evt.fn_order_transition(v_id, 'expired', 'Hold ran out');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create or replace function evt.fn_cancel_order(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o evt.orders;
begin
  select * into o from evt.orders where id = p_id;
  if not found then perform core.raise_error('NOT_FOUND', 'Order not found.'); end if;
  perform core.require_permission('events.manage', o.business_unit_id);
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then perform core.raise_error('VALIDATION_FAILED', 'Say why, for the record.'); end if;
  if exists (select 1 from evt.tickets where order_id = o.id and status = 'used') then
    perform core.raise_error('VALIDATION_FAILED', 'A ticket on this order was already used at the door.');
  end if;
  perform evt.fn_order_transition(o.id, 'cancelled', btrim(p_reason));
end $$;

-- ---------------------------------------------------------------- issuing (EVT-004, EVT-005)
create or replace function evt.fn_tickets_to_send() returns table (ticket_id uuid, order_id uuid)
language sql stable security definer set search_path = '' as $$
  select t.id, t.order_id from evt.tickets t where t.status = 'valid' and t.token_hash is null order by t.created_at limit 500
$$;

-- Set or replace the token (resend). Earlier QR codes for this ticket stop working.
create or replace function evt.fn_set_ticket_token(p_ticket uuid, p_hash bytea) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update evt.tickets set token_hash = p_hash, issued_at = now() where id = p_ticket and status = 'valid';
  if not found then perform core.raise_error('VALIDATION_FAILED', 'Only valid tickets can be sent.'); end if;
end $$;

-- What the ticket page shows to whoever holds the token (the hash is looked up; the token never reaches the database).
create or replace function evt.fn_ticket_by_token(p_hash bytea) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('reference', o.reference, 'status', t.status, 'used_at', t.used_at, 'attendee', a.full_name, 'ticket_type', tt.name,
    'event', e.name, 'venue', e.venue, 'address', e.address, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'slug', e.slug)
  from evt.tickets t join evt.orders o on o.id = t.order_id join evt.event_attendees a on a.id = t.attendee_id
  join evt.ticket_types tt on tt.id = t.ticket_type_id join evt.events e on e.id = t.event_id
  where t.token_hash = p_hash
$$;

-- ---------------------------------------------------------------- check-in (EVT-101..105)
create or replace function evt.fn_check_in(p_event uuid, p_hash bytea, p_ticket uuid default null)
returns table (result text, used_at timestamptz, first_name text, ticket_type text, ticket_id uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  e evt.events;
  t evt.tickets;
begin
  select * into e from evt.events where id = p_event;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  if auth.uid() is null or not evt.can_check_in(e.business_unit_id) then perform core.raise_error('FORBIDDEN'); end if;
  -- EVT-102: one atomic update. Two phones scanning the same code at once: exactly one gets a row back.
  update evt.tickets x set status = 'used', used_at = now(), used_by = auth.uid()
  where x.event_id = e.id and x.status = 'valid' and (x.token_hash = p_hash or (p_hash is null and x.id = p_ticket))
  returning x.* into t;
  if found then
    insert into evt.ticket_status_history (ticket_id, from_status, to_status, actor_id) values (t.id, 'valid', 'used', auth.uid());
    perform core.fn_emit_event('events.ticket.used', 'ticket', t.id, t.business_unit_id, jsonb_build_object('order_id', t.order_id, 'event_id', t.event_id));
    return query select 'admitted'::text, t.used_at, split_part(a.full_name, ' ', 1), tt.name, t.id
      from evt.event_attendees a, evt.ticket_types tt where a.id = t.attendee_id and tt.id = t.ticket_type_id;
    return;
  end if;
  select * into t from evt.tickets x where x.event_id = e.id and (x.token_hash = p_hash or (p_hash is null and x.id = p_ticket));
  if found and t.status = 'used' then
    return query select 'already_used'::text, t.used_at, split_part(a.full_name, ' ', 1), tt.name, t.id
      from evt.event_attendees a, evt.ticket_types tt where a.id = t.attendee_id and tt.id = t.ticket_type_id;
    return;
  end if;
  return query select 'not_valid'::text, null::timestamptz, null::text, null::text, null::uuid;
end $$;

create or replace function evt.fn_checkin_search(p_event uuid, p_query text)
returns table (ticket_id uuid, attendee text, reference text, ticket_type text, status evt.ticket_status, used_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  e evt.events;
  q text := btrim(coalesce(p_query, ''));
begin
  select * into e from evt.events where id = p_event;
  if not found or auth.uid() is null or not evt.can_check_in(e.business_unit_id) then perform core.raise_error('FORBIDDEN'); end if;
  if char_length(q) < 2 then return; end if;
  return query
    select t.id, a.full_name, o.reference, tt.name, t.status, t.used_at
    from evt.tickets t join evt.event_attendees a on a.id = t.attendee_id join evt.orders o on o.id = t.order_id join evt.ticket_types tt on tt.id = t.ticket_type_id
    where t.event_id = e.id and t.status in ('valid', 'used')
      and (a.full_name ilike '%' || replace(replace(q, '%', ''), '_', '') || '%' or o.reference = upper(q))
    order by a.full_name limit 20;
end $$;

create or replace function evt.fn_checkin_stats(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e evt.events;
begin
  select * into e from evt.events where id = p_event;
  if not found or auth.uid() is null or not evt.can_check_in(e.business_unit_id) then perform core.raise_error('FORBIDDEN'); end if;
  return jsonb_build_object(
    'capacity', e.capacity,
    'sold', (select count(*) from evt.tickets where event_id = e.id and status in ('valid', 'used')),
    'admitted', (select count(*) from evt.tickets where event_id = e.id and status = 'used'),
    'last_minute', (select count(*) from evt.tickets where event_id = e.id and status = 'used' and used_at > now() - interval '1 minute'),
    'types', coalesce((select jsonb_agg(jsonb_build_object('name', tt.name,
        'sold', (select count(*) from evt.tickets t where t.ticket_type_id = tt.id and t.status in ('valid', 'used')),
        'admitted', (select count(*) from evt.tickets t where t.ticket_type_id = tt.id and t.status = 'used')) order by tt.position, tt.name)
      from evt.ticket_types tt where tt.event_id = e.id), '[]'));
end $$;

-- ---------------------------------------------------------------- public reads
create or replace function evt.fn_public_events() returns table (slug text, name text, theme text, summary text, venue text, starts_at timestamptz,
  ends_at timestamptz, from_kobo bigint, on_sale boolean, sold_out boolean, unit_slug text)
language sql stable security definer set search_path = '' as $$
  select e.slug, e.name, e.theme, e.summary, e.venue, e.starts_at, e.ends_at,
    (select min(tt.price_kobo) from evt.ticket_types tt where tt.event_id = e.id and tt.active and tt.visibility = 'public'),
    (e.sales_open_at is null or e.sales_open_at <= now()) and (e.sales_close_at is null or e.sales_close_at > now()),
    evt.event_sold(e.id) >= e.capacity, u.slug
  from evt.events e join core.business_units u on u.id = e.business_unit_id and u.status = 'active'
  where e.status = 'published' and e.ends_at > now()
  order by e.starts_at
$$;

create or replace function evt.fn_public_event(p_slug text, p_access_code text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'slug', e.slug, 'name', e.name, 'theme', e.theme, 'summary', e.summary, 'venue', e.venue, 'address', e.address,
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'policies', e.policies, 'unit_slug', u.slug,
    'on_sale', e.starts_at > now() and (e.sales_open_at is null or e.sales_open_at <= now()) and (e.sales_close_at is null or e.sales_close_at > now()),
    'sales_open_at', e.sales_open_at, 'event_left', greatest(e.capacity - evt.event_sold(e.id), 0),
    'ticket_types', coalesce((select jsonb_agg(jsonb_build_object('id', tt.id, 'name', tt.name, 'description', tt.description, 'price_kobo', tt.price_kobo::text,
        'left', greatest(least(tt.quantity - evt.sold(tt.id), e.capacity - evt.event_sold(e.id)), 0), 'per_order_limit', tt.per_order_limit,
        'on_sale', (tt.sales_start_at is null or tt.sales_start_at <= now()) and (tt.sales_end_at is null or tt.sales_end_at > now()),
        'code_only', tt.visibility = 'code') order by tt.position, tt.price_kobo)
      from evt.ticket_types tt where tt.event_id = e.id and tt.active
        and (tt.visibility = 'public' or (nullif(btrim(p_access_code), '') is not null and tt.access_code_hash = sha256(convert_to(lower(btrim(p_access_code)), 'UTF8'))))), '[]'))
  from evt.events e join core.business_units u on u.id = e.business_unit_id
  where e.slug = lower(btrim(p_slug)) and e.status = 'published'
$$;

-- ---------------------------------------------------------------- access
alter table evt.events enable row level security;
alter table evt.event_status_history enable row level security;
alter table evt.ticket_types enable row level security;
alter table evt.promo_codes enable row level security;
alter table evt.orders enable row level security;
alter table evt.order_transitions enable row level security;
alter table evt.order_status_history enable row level security;
alter table evt.event_attendees enable row level security;
alter table evt.tickets enable row level security;
alter table evt.ticket_transitions enable row level security;
alter table evt.ticket_status_history enable row level security;
revoke all on all tables in schema evt from public, anon, authenticated;
grant select on all tables in schema evt to authenticated, service_role;
create policy events_staff on evt.events for select to authenticated using (evt.can_check_in(business_unit_id));
create policy event_history_staff on evt.event_status_history for select to authenticated
  using (exists (select 1 from evt.events e where e.id = event_id and evt.can_manage(e.business_unit_id)));
create policy ticket_types_staff on evt.ticket_types for select to authenticated using (evt.can_check_in(business_unit_id));
create policy promo_codes_staff on evt.promo_codes for select to authenticated using (evt.can_manage(business_unit_id));
create policy orders_staff on evt.orders for select to authenticated using (evt.can_manage(business_unit_id));
create policy orders_own on evt.orders for select to authenticated
  using (exists (select 1 from crm.customers c where c.id = customer_id and c.user_id = auth.uid()));
create policy order_transitions_read on evt.order_transitions for select to authenticated using (true);
create policy ticket_transitions_read on evt.ticket_transitions for select to authenticated using (true);
create policy order_history_staff on evt.order_status_history for select to authenticated
  using (exists (select 1 from evt.orders o where o.id = order_id and evt.can_manage(o.business_unit_id)));
create policy attendees_staff on evt.event_attendees for select to authenticated using (evt.can_manage(business_unit_id));
create policy tickets_staff on evt.tickets for select to authenticated using (evt.can_manage(business_unit_id));
create policy ticket_history_staff on evt.ticket_status_history for select to authenticated
  using (exists (select 1 from evt.tickets t where t.id = ticket_id and evt.can_manage(t.business_unit_id)));
create or replace function evt.auth_can_read_buyer(p_customer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from evt.orders o where o.customer_id = p_customer and evt.can_manage(o.business_unit_id))
$$;
grant execute on function evt.auth_can_read_buyer(uuid) to authenticated, service_role;
create policy customers_read_buyers on crm.customers for select to authenticated using (evt.auth_can_read_buyer(id));

revoke execute on all functions in schema evt from public;
grant execute on function evt.can_manage(uuid), evt.can_check_in(uuid), evt.auth_can_read_buyer(uuid), evt.holds_stock(evt.ticket_status, evt.order_status, timestamptz),
  evt.sold(uuid, uuid), evt.event_sold(uuid, uuid) to authenticated, service_role;
grant execute on function evt.fn_save_event(uuid, uuid, text, text, text, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, int, text),
  evt.fn_event_transition(uuid, evt.event_status),
  evt.fn_save_ticket_type(uuid, uuid, text, text, bigint, int, int, timestamptz, timestamptz, text, text, int, boolean),
  evt.fn_save_promo_code(uuid, text, text, bigint, int, timestamptz, timestamptz), evt.fn_cancel_order(uuid, text),
  evt.fn_check_in(uuid, bytea, uuid), evt.fn_checkin_search(uuid, text), evt.fn_checkin_stats(uuid) to authenticated;
grant execute on function evt.fn_reserve_tickets(uuid, text, text, text, jsonb, text, text, uuid), evt.fn_sweep_orders(), evt.fn_tickets_to_send(),
  evt.fn_set_ticket_token(uuid, bytea) to service_role;
grant execute on function evt.fn_public_events(), evt.fn_public_event(text, text), evt.fn_ticket_by_token(bytea) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- portal: orders next to everything else
create or replace function crm.fn_my_orders() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or crm.my_verified_email() is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'status', o.status, 'event', e.name, 'slug', e.slug, 'venue', e.venue,
      'starts_at', e.starts_at, 'tickets', (select count(*) from evt.tickets t where t.order_id = o.id and t.status in ('valid', 'used')),
      'expires_at', o.expires_at) order by e.starts_at desc)
    from evt.orders o join evt.events e on e.id = o.event_id
    where o.customer_id in (select crm.my_customer_ids()) and o.status <> 'expired'), '[]');
end $$;
revoke execute on function crm.fn_my_orders() from public;
grant execute on function crm.fn_my_orders() to authenticated;

-- Resend from the portal: the server rotates tokens for the caller's own confirmed order.
create or replace function evt.fn_my_order_tickets(p_order uuid) returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if crm.my_verified_email() is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  if not exists (select 1 from evt.orders o where o.id = p_order and o.customer_id in (select crm.my_customer_ids()) and o.status = 'confirmed') then
    perform core.raise_error('NOT_FOUND', 'Order not found.');
  end if;
  return query select t.id from evt.tickets t where t.order_id = p_order and t.status = 'valid';
end $$;
revoke execute on function evt.fn_my_order_tickets(uuid) from public;
grant execute on function evt.fn_my_order_tickets(uuid) to authenticated;

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('events.order.confirmed', 'tickets', 'low', 'permission', 'events.manage', 'Tickets sold. {unit}.', 'Order {reference}.', '/admin/events'),
  ('events.order.paid_without_tickets', 'payment', 'critical', 'permission', 'finance.read', 'Paid but sold out. {unit}.', 'Decide on tickets or a refund for {reference}.', '/admin/events'),
  ('events.order.confirmed', 'tickets', 'high', 'customer', null, 'Your tickets are confirmed. {unit}.', 'Order {reference}. Your tickets are in your email.', '/account');
