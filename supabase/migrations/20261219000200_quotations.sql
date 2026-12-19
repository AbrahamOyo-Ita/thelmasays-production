-- CLN-QUOTE / CLN-004/005/006: reusable versioned quotations and guest acceptance.
create type ops.quote_status as enum ('draft','sent','viewed','accepted','declined','expired','superseded');

create table ops.quotes (
  id uuid primary key default core.uuid_v7(),
  enquiry_id uuid not null references crm.enquiries(id),
  booking_id uuid not null references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  customer_id uuid not null references crm.customers(id),
  version integer not null check (version > 0),
  status ops.quote_status not null default 'draft',
  total_kobo bigint check (total_kobo is null or total_kobo > 0),
  deposit_kobo bigint check (deposit_kobo is null or deposit_kobo >= 0),
  currency char(3) not null default 'NGN',
  terms text check (char_length(terms) <= 2000),
  expires_at timestamptz,
  sent_at timestamptz,
  accepted_at timestamptz,
  accepted_key uuid unique,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  unique (enquiry_id, version),
  check (deposit_kobo is null or total_kobo is null or deposit_kobo <= total_kobo)
);
create index quotes_unit_status_idx on ops.quotes (business_unit_id, status, created_at desc);
create trigger quotes_updated before update on ops.quotes for each row execute function core.tg_set_updated_at();
alter table ops.bookings add constraint bookings_quote_fk foreign key (quote_id) references ops.quotes(id);

create table ops.quote_lines (
  id uuid primary key default core.uuid_v7(),
  quote_id uuid not null references ops.quotes(id) on delete cascade,
  kind ops.catalogue_kind not null,
  label text not null check (char_length(label) between 2 and 200),
  quantity integer not null check (quantity between 1 and 1000),
  unit_price_kobo bigint not null check (unit_price_kobo >= 0 and unit_price_kobo <= 100000000000),
  amount_kobo bigint generated always as (quantity::bigint * unit_price_kobo) stored,
  currency char(3) not null default 'NGN',
  catalogue_id uuid references ops.cleaning_catalogue(id),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (quantity::bigint * unit_price_kobo <= 100000000000)
);
create index quote_lines_quote_idx on ops.quote_lines (quote_id);

create table ops.quote_status_history (
  id uuid primary key default core.uuid_v7(),
  quote_id uuid not null references ops.quotes(id),
  from_status ops.quote_status,
  to_status ops.quote_status not null,
  actor_id uuid,
  reason text,
  created_at timestamptz not null default now()
);
create index quote_history_idx on ops.quote_status_history (quote_id, created_at);

create table ops.quote_transitions (
  from_status ops.quote_status not null,
  to_status ops.quote_status not null,
  primary key (from_status, to_status)
);
insert into ops.quote_transitions values ('draft','sent'), ('sent','viewed'), ('sent','accepted'),
  ('viewed','accepted'), ('sent','declined'), ('viewed','declined'), ('sent','expired'), ('viewed','expired'),
  ('sent','superseded'), ('viewed','superseded');

alter table ops.quotes enable row level security;
alter table ops.quote_lines enable row level security;
alter table ops.quote_status_history enable row level security;
alter table ops.quote_transitions enable row level security;
revoke all on ops.quotes, ops.quote_lines, ops.quote_status_history, ops.quote_transitions from public, anon, authenticated;
grant select on ops.quotes, ops.quote_lines, ops.quote_status_history, ops.quote_transitions to authenticated;
grant all on ops.quotes, ops.quote_lines, ops.quote_status_history, ops.quote_transitions to service_role;
create policy quotes_read on ops.quotes for select to authenticated using (
  core.auth_has_permission('quote.write', business_unit_id) or core.auth_is_owner_of_customer(customer_id));
create policy quote_lines_read on ops.quote_lines for select to authenticated using (
  exists (select 1 from ops.quotes q where q.id = quote_id and
    (core.auth_has_permission('quote.write', q.business_unit_id) or core.auth_is_owner_of_customer(q.customer_id))));
create policy quote_history_read on ops.quote_status_history for select to authenticated using (
  exists (select 1 from ops.quotes q where q.id = quote_id and core.auth_has_permission('quote.write', q.business_unit_id)));
create policy quote_transitions_read on ops.quote_transitions for select to authenticated using (true);

create or replace function ops.fn_create_quote(p_enquiry uuid, p_idempotency_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e crm.enquiries;
  v_booking uuid;
  v_id uuid;
  v_version integer;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED', 'An idempotency key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:quote:' || p_idempotency_key::text, 0));
  select id into v_id from ops.quotes where idempotency_key = p_idempotency_key;
  if v_id is not null then
    if not exists (select 1 from ops.quotes where id = v_id and enquiry_id = p_enquiry) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This key belongs to another quote.');
    end if;
    return v_id;
  end if;
  select * into e from crm.enquiries where id = p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND', 'Enquiry not found.'); end if;
  perform core.require_permission('quote.write', e.business_unit_id);
  if exists (select 1 from ops.quotes where enquiry_id = e.id and status = 'accepted') then
    perform core.raise_error('INVALID_TRANSITION', 'An accepted quote cannot be replaced.');
  end if;
  select id into v_booking from ops.bookings where enquiry_id = e.id;
  if v_booking is null then v_booking := ops.fn_create_booking(e.id, p_idempotency_key); end if;
  select coalesce(max(version), 0) + 1 into v_version from ops.quotes where enquiry_id = e.id;
  insert into ops.quotes (enquiry_id, booking_id, business_unit_id, customer_id, version, idempotency_key, created_by)
  values (e.id, v_booking, e.business_unit_id, e.customer_id, v_version, p_idempotency_key, auth.uid())
  returning id into v_id;
  insert into ops.quote_status_history (quote_id, to_status, actor_id) values (v_id, 'draft', auth.uid());
  perform core.fn_emit_event('quote.draft', 'quote', v_id, e.business_unit_id,
    jsonb_build_object('enquiry_id', e.id, 'booking_id', v_booking, 'version', v_version));
  return v_id;
end $$;

create or replace function ops.fn_add_quote_line(p_quote uuid, p_kind ops.catalogue_kind, p_label text,
  p_quantity integer, p_unit_price_kobo bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  q ops.quotes;
  v_id uuid;
begin
  select * into q from ops.quotes where id = p_quote for update;
  if q.id is null then perform core.raise_error('NOT_FOUND', 'Quote not found.'); end if;
  perform core.require_permission('quote.write', q.business_unit_id);
  if q.status <> 'draft' then perform core.raise_error('INVALID_TRANSITION', 'Only a draft quote can be edited.'); end if;
  if p_quantity < 1 or p_quantity > 1000 or p_unit_price_kobo < 0 or
    p_quantity::bigint * p_unit_price_kobo > 100000000000 then
    perform core.raise_error('VALIDATION_FAILED', 'Check the quantity and price.');
  end if;
  insert into ops.quote_lines (quote_id, kind, label, quantity, unit_price_kobo, created_by)
  values (q.id, p_kind, trim(p_label), p_quantity, p_unit_price_kobo, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function ops.fn_quote_transition(p_quote uuid, p_to ops.quote_status, p_reason text default null)
returns ops.quote_status language plpgsql security definer set search_path = '' as $$
declare
  q ops.quotes;
  s ops.cleaning_services;
  e crm.enquiries;
  v_total bigint;
  v_deposit bigint;
  v_previous uuid;
begin
  select * into q from ops.quotes where id = p_quote for update;
  if q.id is null then perform core.raise_error('NOT_FOUND', 'Quote not found.'); end if;
  perform core.require_permission('quote.write', q.business_unit_id);
  if not exists (select 1 from ops.quote_transitions where from_status = q.status and to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', 'That quote move is not allowed.');
  end if;
  if p_to = 'sent' then
    select coalesce(sum(amount_kobo), 0)::bigint into v_total from ops.quote_lines where quote_id = q.id;
    if v_total <= 0 then perform core.raise_error('VALIDATION_FAILED', 'Add priced lines before sending the quote.'); end if;
    select * into e from crm.enquiries where id = q.enquiry_id;
    select * into s from ops.cleaning_services where business_unit_id = q.business_unit_id and service_key = e.service_key;
    if s.service_key is null then perform core.raise_error('NOT_FOUND', 'Service settings not found.'); end if;
    v_deposit := case s.deposit_mode when 'none' then 0
      when 'fixed' then s.deposit_fixed_kobo
      else (v_total * s.deposit_percent + 99) / 100 end;
    if v_deposit > v_total then perform core.raise_error('VALIDATION_FAILED', 'Fixed deposit exceeds the quote.'); end if;
    update ops.quotes set total_kobo = v_total, deposit_kobo = v_deposit,
      expires_at = now() + make_interval(days => s.quote_valid_days), sent_at = now() where id = q.id;
    for v_previous in select id from ops.quotes where enquiry_id = q.enquiry_id
      and id <> q.id and status in ('sent','viewed') loop
      perform ops.fn_quote_transition(v_previous, 'superseded');
    end loop;
    if (select status from ops.bookings where id = q.booking_id) = 'submitted' then
      perform ops.fn_booking_transition(q.booking_id, 'under_review');
    end if;
    if (select status from ops.bookings where id = q.booking_id) = 'under_review' then
      perform ops.fn_booking_transition(q.booking_id, 'quoted');
    end if;
    update ops.bookings set quote_id = q.id where id = q.booking_id;
  elsif p_to = 'accepted' then
    if q.expires_at <= now() then perform core.raise_error('QUOTE_EXPIRED', 'This quote has expired. Ask for a new one.'); end if;
    if exists (select 1 from ops.quotes where enquiry_id = q.enquiry_id and version > q.version and status in ('sent','viewed','accepted')) then
      perform core.raise_error('INVALID_TRANSITION', 'A newer quote is available.');
    end if;
    if not exists (select 1 from ops.bookings where id = q.booking_id and order_id is not null) then
      perform core.raise_error('INVALID_TRANSITION', 'Accept this quote through the private link.');
    end if;
    update ops.quotes set accepted_at = now() where id = q.id;
    perform ops.fn_booking_transition(q.booking_id, 'awaiting_payment');
    perform ops.fn_try_confirm_booking(q.booking_id);
  end if;
  update ops.quotes set status = p_to where id = q.id;
  insert into ops.quote_status_history (quote_id, from_status, to_status, actor_id, reason)
  values (q.id, q.status, p_to, auth.uid(), nullif(trim(p_reason), ''));
  perform core.fn_emit_event('quote.' || p_to::text, 'quote', q.id, q.business_unit_id,
    jsonb_build_object('enquiry_id', q.enquiry_id, 'booking_id', q.booking_id, 'version', q.version));
  return p_to;
end $$;

create or replace function core.fn_accept_guest_quote(p_reference text, p_token_hash bytea, p_idempotency_key uuid)
returns table (booking_id uuid, order_id uuid, deposit_invoice_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  e crm.enquiries;
  q ops.quotes;
  b ops.bookings;
  v_order uuid;
  v_deposit_invoice uuid;
  v_existing uuid;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED', 'An idempotency key is required.'); end if;
  select * into e from crm.enquiries where reference = upper(p_reference);
  if e.id is null or not exists (select 1 from core.guest_tokens t where t.record_type = 'enquiry'
    and t.record_id = e.id and t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now()) then
    perform core.raise_error('NOT_FOUND', 'Quote link not found.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:accept:' || e.id::text, 0));
  select * into q from ops.quotes where enquiry_id = e.id order by version desc limit 1 for update;
  if q.id is null then perform core.raise_error('NOT_FOUND', 'No quote has been sent yet.'); end if;
  select * into b from ops.bookings where id = q.booking_id for update;
  if q.status = 'accepted' and b.order_id is not null then
    return query select b.id, b.order_id, b.deposit_invoice_id;
    return;
  end if;
  if q.status not in ('sent','viewed') then perform core.raise_error('INVALID_TRANSITION', 'This quote cannot be accepted.'); end if;
  if q.expires_at <= now() then perform core.raise_error('QUOTE_EXPIRED', 'This quote has expired. Ask for a new one.'); end if;
  select id into v_existing from ops.quotes where accepted_key = p_idempotency_key;
  if v_existing is not null and v_existing <> q.id then
    perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This key belongs to another quote.');
  end if;
  v_order := fin.fn_create_order(q.business_unit_id, q.customer_id, 'Crystal Clean ' || e.service_key, 'booking', b.id);
  if q.deposit_kobo > 0 then
    v_deposit_invoice := fin.fn_issue_invoice(v_order, 'deposit', q.deposit_kobo, q.expires_at);
  end if;
  if q.total_kobo - q.deposit_kobo > 0 then
    perform fin.fn_issue_invoice(v_order, case when q.deposit_kobo = 0 then 'full'::fin.invoice_kind else 'balance'::fin.invoice_kind end,
      q.total_kobo - q.deposit_kobo);
  end if;
  update ops.bookings set order_id = v_order, deposit_invoice_id = v_deposit_invoice,
    total_kobo = q.total_kobo, deposit_kobo = q.deposit_kobo where id = b.id;
  update ops.quotes set accepted_key = p_idempotency_key where id = q.id;
  perform ops.fn_quote_transition(q.id, 'accepted');
  return query select b.id, v_order, v_deposit_invoice;
end $$;

-- Expiry uses the same transition function so history and event emission stay atomic.
create or replace function ops.fn_expire_quotes() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in select id from ops.quotes where status in ('sent','viewed') and expires_at <= now()
    order by expires_at limit 100 for update skip locked loop
    perform ops.fn_quote_transition(v_id, 'expired');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke execute on function ops.fn_create_quote(uuid,uuid), ops.fn_add_quote_line(uuid,ops.catalogue_kind,text,integer,bigint),
  ops.fn_quote_transition(uuid,ops.quote_status,text), core.fn_accept_guest_quote(text,bytea,uuid),
  ops.fn_expire_quotes() from public;
grant execute on function ops.fn_create_quote(uuid,uuid), ops.fn_add_quote_line(uuid,ops.catalogue_kind,text,integer,bigint),
  ops.fn_quote_transition(uuid,ops.quote_status,text) to authenticated, service_role;
grant execute on function core.fn_accept_guest_quote(text,bytea,uuid) to anon, authenticated, service_role;
grant execute on function ops.fn_expire_quotes() to service_role;
