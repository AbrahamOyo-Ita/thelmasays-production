-- Billing and payments. FND-PAY-01..09. Money is bigint kobo plus char(3) currency.
-- Payment status is never stored: it is derived from allocations, refunds and disputes (FND-PAY-06).

create type fin.invoice_kind as enum ('full', 'deposit', 'balance', 'instalment');
create type fin.invoice_status as enum ('issued', 'void');
create type fin.intent_status as enum ('created', 'pending', 'succeeded', 'failed', 'expired', 'exception', 'refund_pending', 'reversed');
create type fin.payment_status as enum ('unpaid', 'pending', 'partially_paid', 'paid', 'overpaid', 'refund_pending',
  'partially_refunded', 'refunded', 'disputed', 'reversed');

-- ---------------------------------------------------------------- orders (FND-PAY-01)

create table fin.billable_orders (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  currency char(3) not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  description text not null check (char_length(description) between 1 and 200),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);
create trigger billable_orders_updated before update on fin.billable_orders for each row execute function core.tg_set_updated_at();
create index billable_orders_customer_idx on fin.billable_orders (customer_id);
create index billable_orders_unit_idx on fin.billable_orders (business_unit_id, created_at desc);

-- Explicit link from an order to the record it bills (booking, engagement, ticket order, requisition, course seat).
create table fin.order_sources (
  order_id uuid not null references fin.billable_orders (id),
  source_type text not null check (source_type ~ '^[a-z_]+$'),
  source_id uuid not null,
  primary key (order_id, source_type, source_id),
  unique (source_type, source_id)
);

-- ---------------------------------------------------------------- invoices (FND-PAY-02)

create table fin.invoice_counters (
  year int primary key,
  last_value int not null default 0
);

create table fin.invoices (
  id uuid primary key default core.uuid_v7(),
  number text not null unique check (number ~ '^INV-[0-9]{4}-[0-9]{6}$'),
  order_id uuid not null references fin.billable_orders (id),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  kind fin.invoice_kind not null,
  sequence int not null default 1 check (sequence > 0),
  amount_kobo bigint not null check (amount_kobo > 0 and amount_kobo <= 100000000000),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  status fin.invoice_status not null default 'issued',
  due_at timestamptz,
  issued_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  unique (order_id, kind, sequence),
  check ((status = 'void') = (voided_at is not null))
);
create trigger invoices_updated before update on fin.invoices for each row execute function core.tg_set_updated_at();
create index invoices_order_idx on fin.invoices (order_id);
create index invoices_customer_idx on fin.invoices (customer_id, issued_at desc);
create index invoices_unit_idx on fin.invoices (business_unit_id, issued_at desc);

-- ---------------------------------------------------------------- intents, transactions, allocations

create table fin.payment_intents (
  id uuid primary key default core.uuid_v7(),
  order_id uuid not null references fin.billable_orders (id),
  invoice_id uuid not null references fin.invoices (id),
  business_unit_id uuid not null references core.business_units (id),
  reference text not null unique check (reference ~ '^PAY-[2-9A-Z]{8}$'),
  provider text not null check (provider in ('paystack', 'flutterwave', 'offline', 'fake')),
  channel text check (channel in ('card', 'bank_transfer', 'ussd', 'bank')),
  expected_amount_kobo bigint not null check (expected_amount_kobo > 0),
  currency char(3) not null default 'NGN',
  status fin.intent_status not null default 'created',
  authorization_url text,
  provider_access_code text,
  idempotency_key uuid unique,
  expires_at timestamptz not null default now() + interval '24 hours',
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);
create trigger payment_intents_updated before update on fin.payment_intents for each row execute function core.tg_set_updated_at();
create index payment_intents_invoice_idx on fin.payment_intents (invoice_id, status);
create index payment_intents_pending_idx on fin.payment_intents (created_at) where status in ('created', 'pending');
-- At most one live intent per invoice: double taps and two tabs reuse it instead of opening a second checkout.
create unique index payment_intents_one_live_uq on fin.payment_intents (invoice_id) where status in ('created', 'pending');

create table fin.payment_intent_history (
  id uuid primary key default core.uuid_v7(),
  intent_id uuid not null references fin.payment_intents (id),
  from_status fin.intent_status,
  to_status fin.intent_status not null,
  reason text,
  created_at timestamptz not null default now()
);
create index payment_intent_history_idx on fin.payment_intent_history (intent_id, created_at);

create table fin.payment_transactions (
  id uuid primary key default core.uuid_v7(),
  intent_id uuid references fin.payment_intents (id),
  business_unit_id uuid not null references core.business_units (id),
  provider text not null,
  provider_transaction_id text not null,
  reference text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency char(3) not null,
  status text not null check (status in ('succeeded', 'failed', 'exception', 'reversed')),
  channel text,
  paid_at timestamptz,
  verified_at timestamptz,
  raw jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (provider, provider_transaction_id)
);
create index payment_transactions_intent_idx on fin.payment_transactions (intent_id);

create table fin.payment_allocations (
  id uuid primary key default core.uuid_v7(),
  transaction_id uuid not null references fin.payment_transactions (id),
  invoice_id uuid not null references fin.invoices (id),
  amount_kobo bigint not null check (amount_kobo > 0),
  created_at timestamptz not null default now(),
  unique (transaction_id, invoice_id)
);
create index payment_allocations_invoice_idx on fin.payment_allocations (invoice_id);

create table fin.refunds (
  id uuid primary key default core.uuid_v7(),
  transaction_id uuid not null references fin.payment_transactions (id),
  invoice_id uuid not null references fin.invoices (id),
  business_unit_id uuid not null references core.business_units (id),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency char(3) not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'processing', 'succeeded', 'failed', 'rejected')),
  reason text not null check (char_length(reason) between 3 and 500),
  provider_refund_id text,
  requested_by uuid references auth.users (id),
  approved_by uuid references auth.users (id),
  decided_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger refunds_updated before update on fin.refunds for each row execute function core.tg_set_updated_at();
create index refunds_invoice_idx on fin.refunds (invoice_id);
create index refunds_transaction_idx on fin.refunds (transaction_id);

create table fin.disputes (
  id uuid primary key default core.uuid_v7(),
  transaction_id uuid not null references fin.payment_transactions (id),
  provider_dispute_id text,
  amount_kobo bigint not null check (amount_kobo > 0),
  status text not null default 'open' check (status in ('open', 'won', 'lost')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (transaction_id, provider_dispute_id)
);

-- FND-PAY-05: dedupe for every provider event.
create table fin.webhook_receipts (
  provider text not null,
  event_key text not null,
  event_type text not null,
  received_at timestamptz not null default now(),
  processing_status text not null default 'received' check (processing_status in ('received', 'processed', 'ignored', 'failed')),
  result text,
  error text,
  processed_at timestamptz,
  primary key (provider, event_key)
);

-- FND-PAY-07: mismatches never fulfil; they wait here for a human.
create table fin.payment_exceptions (
  id uuid primary key default core.uuid_v7(),
  intent_id uuid references fin.payment_intents (id),
  transaction_id uuid references fin.payment_transactions (id),
  business_unit_id uuid references core.business_units (id),
  kind text not null check (kind in ('amount_mismatch', 'currency_mismatch', 'unknown_reference', 'paid_after_expiry', 'invoice_void', 'client_amount_ignored')),
  expected_amount_kobo bigint,
  received_amount_kobo bigint,
  expected_currency char(3),
  received_currency char(3),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text,
  resolved_by uuid references auth.users (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_exceptions_open_idx on fin.payment_exceptions (created_at) where status = 'open';

-- ---------------------------------------------------------------- derived status (FND-PAY-06)

-- One rule set for invoices and orders. Mirrored in src/domain/fin/payment-status.ts and checked against the same fixtures.
create or replace function fin.derive_payment_status(
  p_total_kobo bigint,
  p_paid_kobo bigint,          -- allocated from succeeded transactions (reversed excluded)
  p_refunded_kobo bigint,      -- refunds that succeeded
  p_has_pending_intent boolean,
  p_has_refund_pending boolean,
  p_has_open_dispute boolean,
  p_has_reversal boolean
) returns fin.payment_status
language sql immutable set search_path = '' as $$
  select case
    when p_has_open_dispute then 'disputed'
    when p_has_reversal and p_paid_kobo = 0 then 'reversed'
    when p_has_refund_pending then 'refund_pending'
    when p_refunded_kobo > 0 and p_refunded_kobo >= p_paid_kobo then 'refunded'
    when p_refunded_kobo > 0 then 'partially_refunded'
    when p_paid_kobo > p_total_kobo then 'overpaid'
    when p_paid_kobo = p_total_kobo and p_total_kobo > 0 then 'paid'
    when p_paid_kobo > 0 then 'partially_paid'
    when p_has_pending_intent then 'pending'
    else 'unpaid'
  end::fin.payment_status
$$;
grant execute on function fin.derive_payment_status(bigint, bigint, bigint, boolean, boolean, boolean, boolean) to authenticated, service_role;

create view fin.invoice_balance with (security_invoker = true) as
  select i.id as invoice_id, i.number, i.order_id, i.business_unit_id, i.customer_id, i.kind, i.currency, i.status as invoice_status,
         i.amount_kobo as total_kobo,
         a.paid_kobo,
         r.refunded_kobo,
         r.refund_pending_kobo,
         greatest(i.amount_kobo - (a.paid_kobo - r.refunded_kobo), 0) as outstanding_kobo,
         greatest(a.paid_kobo - r.refunded_kobo - r.refund_pending_kobo, 0) as refundable_kobo,
         case when i.status = 'void' then null else fin.derive_payment_status(i.amount_kobo, a.paid_kobo, r.refunded_kobo,
           p.has_pending, r.refund_pending_kobo > 0, d.has_open, a.has_reversal) end as payment_status
  from fin.invoices i
  cross join lateral (
    select coalesce(sum(al.amount_kobo) filter (where t.status = 'succeeded'), 0)::bigint as paid_kobo,
           coalesce(bool_or(t.status = 'reversed'), false) as has_reversal
    from fin.payment_allocations al join fin.payment_transactions t on t.id = al.transaction_id
    where al.invoice_id = i.id
  ) a
  cross join lateral (
    select coalesce(sum(rf.amount_kobo) filter (where rf.status = 'succeeded'), 0)::bigint as refunded_kobo,
           coalesce(sum(rf.amount_kobo) filter (where rf.status in ('requested', 'approved', 'processing')), 0)::bigint as refund_pending_kobo
    from fin.refunds rf where rf.invoice_id = i.id
  ) r
  cross join lateral (
    select exists (select 1 from fin.payment_intents pi where pi.invoice_id = i.id and pi.status = 'pending' and pi.expires_at > now()) as has_pending
  ) p
  cross join lateral (
    select exists (select 1 from fin.disputes ds join fin.payment_allocations al on al.transaction_id = ds.transaction_id
                   where al.invoice_id = i.id and ds.status = 'open') as has_open
  ) d;

create view fin.order_payment_status with (security_invoker = true) as
  select o.id as order_id, o.business_unit_id, o.customer_id, o.currency,
         coalesce(sum(b.total_kobo), 0)::bigint as total_kobo,
         coalesce(sum(b.paid_kobo), 0)::bigint as paid_kobo,
         coalesce(sum(b.refunded_kobo), 0)::bigint as refunded_kobo,
         coalesce(sum(b.outstanding_kobo), 0)::bigint as outstanding_kobo,
         fin.derive_payment_status(coalesce(sum(b.total_kobo), 0)::bigint, coalesce(sum(b.paid_kobo), 0)::bigint,
           coalesce(sum(b.refunded_kobo), 0)::bigint, coalesce(bool_or(b.payment_status = 'pending'), false),
           coalesce(bool_or(b.refund_pending_kobo > 0), false), coalesce(bool_or(b.payment_status = 'disputed'), false),
           coalesce(bool_or(b.payment_status = 'reversed'), false)) as payment_status
  from fin.billable_orders o
  left join fin.invoice_balance b on b.order_id = o.id and b.invoice_status = 'issued'
  group by o.id;

-- ---------------------------------------------------------------- RLS (finance.* or own records only)

alter table fin.billable_orders enable row level security;
alter table fin.order_sources enable row level security;
alter table fin.invoice_counters enable row level security;
alter table fin.invoices enable row level security;
alter table fin.payment_intents enable row level security;
alter table fin.payment_intent_history enable row level security;
alter table fin.payment_transactions enable row level security;
alter table fin.payment_allocations enable row level security;
alter table fin.refunds enable row level security;
alter table fin.disputes enable row level security;
alter table fin.webhook_receipts enable row level security;
alter table fin.payment_exceptions enable row level security;

revoke all on all tables in schema fin from public, anon, authenticated;
grant all on all tables in schema fin to service_role;
grant select on fin.billable_orders, fin.order_sources, fin.invoices, fin.payment_intents, fin.payment_intent_history,
  fin.payment_transactions, fin.payment_allocations, fin.refunds, fin.disputes, fin.payment_exceptions,
  fin.invoice_balance, fin.order_payment_status to authenticated;

create policy orders_read on fin.billable_orders for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id) or core.auth_is_owner_of_customer(customer_id));
create policy order_sources_read on fin.order_sources for select to authenticated
  using (exists (select 1 from fin.billable_orders o where o.id = order_id));
create policy invoices_read on fin.invoices for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id) or core.auth_is_owner_of_customer(customer_id));
create policy intents_read on fin.payment_intents for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id));
create policy intent_history_read on fin.payment_intent_history for select to authenticated
  using (exists (select 1 from fin.payment_intents pi where pi.id = intent_id));
create policy transactions_read on fin.payment_transactions for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id)
         or exists (select 1 from fin.payment_allocations al join fin.invoices i on i.id = al.invoice_id
                    where al.transaction_id = payment_transactions.id and core.auth_is_owner_of_customer(i.customer_id)));
create policy allocations_read on fin.payment_allocations for select to authenticated
  using (exists (select 1 from fin.invoices i where i.id = invoice_id));
create policy refunds_read on fin.refunds for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id)
         or exists (select 1 from fin.invoices i where i.id = invoice_id and core.auth_is_owner_of_customer(i.customer_id)));
create policy disputes_read on fin.disputes for select to authenticated
  using (exists (select 1 from fin.payment_transactions t where t.id = transaction_id and core.auth_has_permission('finance.read', t.business_unit_id)));
create policy exceptions_read on fin.payment_exceptions for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id));

-- ---------------------------------------------------------------- functions

create or replace function fin.fn_create_order(p_unit uuid, p_customer uuid, p_description text, p_source_type text, p_source_id uuid,
  p_currency char(3) default 'NGN') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform core.require_permission('finance.invoice.write', p_unit);
  select order_id into v_id from fin.order_sources where source_type = p_source_type and source_id = p_source_id;
  if v_id is not null then return v_id; end if;
  insert into fin.billable_orders (business_unit_id, customer_id, currency, description, created_by)
  values (p_unit, p_customer, p_currency, p_description, auth.uid()) returning id into v_id;
  insert into fin.order_sources (order_id, source_type, source_id) values (v_id, p_source_type, p_source_id);
  perform core.fn_emit_event('order.created', 'order', v_id, p_unit, jsonb_build_object('source_type', p_source_type, 'source_id', p_source_id));
  return v_id;
end $$;

create or replace function fin.fn_issue_invoice(p_order uuid, p_kind fin.invoice_kind, p_amount_kobo bigint, p_due_at timestamptz default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  o fin.billable_orders;
  v_year int := extract(year from now() at time zone 'Africa/Lagos')::int;
  v_seq int;
  v_kind_seq int;
  v_id uuid;
begin
  select * into o from fin.billable_orders where id = p_order for update;
  if o.id is null then perform core.raise_error('NOT_FOUND', 'Order not found.'); end if;
  perform core.require_permission('finance.invoice.write', o.business_unit_id);
  if o.cancelled_at is not null then perform core.raise_error('VALIDATION_FAILED', 'This order was cancelled.'); end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 then perform core.raise_error('VALIDATION_FAILED', 'Amount must be more than zero.'); end if;

  insert into fin.invoice_counters (year, last_value) values (v_year, 1)
  on conflict (year) do update set last_value = fin.invoice_counters.last_value + 1
  returning last_value into v_seq;
  select coalesce(max(sequence), 0) + 1 into v_kind_seq from fin.invoices where order_id = p_order and kind = p_kind;

  insert into fin.invoices (number, order_id, business_unit_id, customer_id, kind, sequence, amount_kobo, currency, due_at, created_by)
  values (format('INV-%s-%s', v_year, lpad(v_seq::text, 6, '0')), o.id, o.business_unit_id, o.customer_id, p_kind, v_kind_seq,
          p_amount_kobo, o.currency, p_due_at, auth.uid())
  returning id into v_id;
  perform core.fn_emit_event('invoice.issued', 'invoice', v_id, o.business_unit_id,
    jsonb_build_object('order_id', o.id, 'kind', p_kind, 'amount_kobo', p_amount_kobo, 'currency', o.currency));
  return v_id;
end $$;

create or replace function fin.fn_void_invoice(p_invoice uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i fin.invoices;
begin
  select * into i from fin.invoices where id = p_invoice for update;
  if i.id is null then perform core.raise_error('NOT_FOUND', 'Invoice not found.'); end if;
  perform core.require_permission('finance.invoice.write', i.business_unit_id);
  if i.status = 'void' then return; end if;
  if nullif(trim(p_reason), '') is null then perform core.raise_error('VALIDATION_FAILED', 'Add a reason.'); end if;
  if exists (select 1 from fin.payment_allocations where invoice_id = i.id) then
    perform core.raise_error('VALIDATION_FAILED', 'This invoice has payments. Refund them before voiding.');
  end if;
  update fin.invoices set status = 'void', voided_at = now(), void_reason = left(trim(p_reason), 500) where id = i.id;
  perform fin.fn_payment_intent_transition(pi.id, 'expired', 'invoice voided')
  from fin.payment_intents pi where pi.invoice_id = i.id and pi.status in ('created', 'pending');
  perform audit.fn_log('invoice.voided', 'invoice', i.id, i.business_unit_id, jsonb_build_object('number', i.number));
  perform core.fn_emit_event('invoice.voided', 'invoice', i.id, i.business_unit_id, jsonb_build_object('order_id', i.order_id));
end $$;

-- Payment intent state machine (PRD section 16).
create table fin.intent_transitions (
  from_status fin.intent_status not null,
  to_status fin.intent_status not null,
  primary key (from_status, to_status)
);
alter table fin.intent_transitions enable row level security;
grant select on fin.intent_transitions to service_role;
insert into fin.intent_transitions values
  ('created', 'pending'), ('created', 'expired'), ('created', 'failed'),
  ('created', 'succeeded'), ('created', 'exception'),   -- server died before marking pending: money is still recorded
  ('pending', 'succeeded'), ('pending', 'failed'), ('pending', 'expired'), ('pending', 'exception'),
  ('expired', 'succeeded'), ('expired', 'exception'),   -- money arrived after expiry: still recorded
  ('failed', 'succeeded'),                               -- a later successful attempt on the same reference
  ('succeeded', 'refund_pending'), ('succeeded', 'reversed'),
  ('refund_pending', 'succeeded'), ('refund_pending', 'reversed');

create or replace function fin.fn_payment_intent_transition(p_intent uuid, p_to fin.intent_status, p_reason text default null)
returns fin.intent_status
language plpgsql security definer set search_path = '' as $$
declare
  pi fin.payment_intents;
begin
  select * into pi from fin.payment_intents where id = p_intent for update;
  if pi.id is null then perform core.raise_error('NOT_FOUND', 'Payment not found.'); end if;
  if pi.status = p_to then return p_to; end if;
  if not exists (select 1 from fin.intent_transitions t where t.from_status = pi.status and t.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('A payment cannot move from %s to %s.', pi.status, p_to));
  end if;
  update fin.payment_intents set status = p_to where id = pi.id;
  insert into fin.payment_intent_history (intent_id, from_status, to_status, reason) values (pi.id, pi.status, p_to, p_reason);
  perform core.fn_emit_event('payment_intent.' || p_to::text, 'payment_intent', pi.id, pi.business_unit_id,
    jsonb_build_object('reference', pi.reference, 'invoice_id', pi.invoice_id, 'order_id', pi.order_id, 'from', pi.status));
  return p_to;
end $$;

-- FND-PAY-03: the amount always comes from the invoice. There is no amount parameter.
create or replace function fin.fn_create_payment_intent(p_invoice uuid, p_provider text, p_channel text default null,
  p_idempotency_key uuid default null)
returns table (intent_id uuid, reference text, amount_kobo bigint, currency char(3), expires_at timestamptz, status fin.intent_status,
  authorization_url text, reused boolean)
language plpgsql security definer set search_path = '' as $$
declare
  i fin.invoices;
  b record;
  existing fin.payment_intents;
  v_id uuid;
  v_ref text;
begin
  -- Same key from parallel requests: wait for the first to commit, then return its result.
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('idem:' || p_idempotency_key::text, 0));
  end if;
  if p_idempotency_key is not null then
    select * into existing from fin.payment_intents where idempotency_key = p_idempotency_key;
    if existing.id is not null then
      if existing.invoice_id <> p_invoice then perform core.raise_error('IDEMPOTENCY_CONFLICT', 'That key was used for another payment.'); end if;
      return query select existing.id, existing.reference, existing.expected_amount_kobo, existing.currency, existing.expires_at,
        existing.status, existing.authorization_url, true;
      return;
    end if;
  end if;

  -- Lock the invoice so two requests cannot open two checkouts for the same balance.
  select * into i from fin.invoices where id = p_invoice for update;
  if i.id is null then perform core.raise_error('NOT_FOUND', 'Invoice not found.'); end if;
  if auth.uid() is not null and not core.auth_is_owner_of_customer(i.customer_id)
     and not core.auth_has_permission('finance.invoice.write', i.business_unit_id) then
    perform core.raise_error('NOT_FOUND', 'Invoice not found.');
  end if;
  if i.status = 'void' then perform core.raise_error('VALIDATION_FAILED', 'This invoice was cancelled.'); end if;

  select * into b from fin.invoice_balance where invoice_id = i.id;
  if b.outstanding_kobo <= 0 then perform core.raise_error('INVOICE_SETTLED', 'This invoice is already paid.'); end if;

  -- Expire a stale live intent, then reuse a live one with the right amount.
  perform fin.fn_payment_intent_transition(pi.id, 'expired', 'expired before reuse')
  from fin.payment_intents pi where pi.invoice_id = i.id and pi.status in ('created', 'pending') and pi.expires_at <= now();
  select * into existing from fin.payment_intents pi
  where pi.invoice_id = i.id and pi.status in ('created', 'pending') and pi.expires_at > now();
  if existing.id is not null then
    if existing.expected_amount_kobo = b.outstanding_kobo and existing.provider = p_provider then
      return query select existing.id, existing.reference, existing.expected_amount_kobo, existing.currency, existing.expires_at,
        existing.status, existing.authorization_url, true;
      return;
    end if;
    perform fin.fn_payment_intent_transition(existing.id, 'expired', 'replaced');
  end if;

  for attempt in 1 .. 8 loop
    v_ref := 'PAY-' || core.random_code(8);
    begin
      insert into fin.payment_intents (order_id, invoice_id, business_unit_id, reference, provider, channel, expected_amount_kobo,
        currency, idempotency_key, created_by)
      values (i.order_id, i.id, i.business_unit_id, v_ref, p_provider, p_channel, b.outstanding_kobo, i.currency,
        p_idempotency_key, auth.uid())
      returning id into v_id;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into fin.payment_intent_history (intent_id, from_status, to_status) values (v_id, null, 'created');
  return query select pi.id, pi.reference, pi.expected_amount_kobo, pi.currency, pi.expires_at, pi.status, pi.authorization_url, false
  from fin.payment_intents pi where pi.id = v_id;
end $$;

-- After the provider accepts initialisation.
create or replace function fin.fn_mark_intent_pending(p_intent uuid, p_authorization_url text, p_access_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update fin.payment_intents set authorization_url = p_authorization_url, provider_access_code = p_access_code where id = p_intent;
  perform fin.fn_payment_intent_transition(p_intent, 'pending', 'checkout initialised');
end $$;

-- Step 2 of the webhook: returns false if this provider event was seen before.
create or replace function fin.fn_record_webhook(p_provider text, p_event_key text, p_event_type text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into fin.webhook_receipts (provider, event_key, event_type) values (p_provider, p_event_key, p_event_type);
  return true;
exception when unique_violation then
  return false;
end $$;

create or replace function fin.fn_finish_webhook(p_provider text, p_event_key text, p_status text, p_result text, p_error text default null)
returns void
language sql security definer set search_path = '' as $$
  update fin.webhook_receipts set processing_status = p_status, result = p_result, error = left(p_error, 2000), processed_at = now()
  where provider = p_provider and event_key = p_event_key
$$;

-- Step 4: called only with data from the provider's Verify Transaction response, never from the webhook body.
-- One transaction: record the transaction, compare, allocate, transition, emit. Returns what happened.
create or replace function fin.fn_settle_verified_transaction(
  p_provider text,
  p_reference text,
  p_provider_transaction_id text,
  p_amount_kobo bigint,
  p_currency char(3),
  p_provider_status text,         -- 'success' or 'failed' or 'abandoned'
  p_paid_at timestamptz,
  p_channel text,
  p_raw jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pi fin.payment_intents;
  inv fin.invoices;
  v_txn uuid;
  v_existing fin.payment_transactions;
  v_status text;
begin
  select * into pi from fin.payment_intents where reference = p_reference for update;
  if pi.id is null then
    insert into fin.payment_exceptions (kind, received_amount_kobo, received_currency) values ('unknown_reference', p_amount_kobo, p_currency);
    return 'unknown_reference';
  end if;

  select * into v_existing from fin.payment_transactions where provider = p_provider and provider_transaction_id = p_provider_transaction_id;
  if v_existing.id is not null then return 'duplicate:' || v_existing.status; end if;

  if p_provider_status <> 'success' then
    if pi.status in ('created', 'pending') then
      perform fin.fn_payment_intent_transition(pi.id, 'failed', 'provider reported ' || p_provider_status);
    end if;
    return 'failed';
  end if;

  select * into inv from fin.invoices where id = pi.invoice_id for update;

  v_status := case
    when p_currency <> pi.currency then 'currency_mismatch'
    when p_amount_kobo <> pi.expected_amount_kobo then 'amount_mismatch'
    when inv.status = 'void' then 'invoice_void'
    else 'ok' end;

  insert into fin.payment_transactions (intent_id, business_unit_id, provider, provider_transaction_id, reference, amount_kobo, currency,
    status, channel, paid_at, verified_at, raw)
  values (pi.id, pi.business_unit_id, p_provider, p_provider_transaction_id, p_reference, p_amount_kobo, p_currency,
    case when v_status = 'ok' then 'succeeded' else 'exception' end, p_channel, p_paid_at, now(), coalesce(p_raw, '{}'))
  on conflict (provider, provider_transaction_id) do nothing
  returning id into v_txn;
  if v_txn is null then return 'duplicate'; end if;

  if v_status <> 'ok' then
    insert into fin.payment_exceptions (intent_id, transaction_id, business_unit_id, kind, expected_amount_kobo, received_amount_kobo,
      expected_currency, received_currency)
    values (pi.id, v_txn, pi.business_unit_id, v_status, pi.expected_amount_kobo, p_amount_kobo, pi.currency, p_currency);
    if pi.status <> 'exception' then perform fin.fn_payment_intent_transition(pi.id, 'exception', v_status); end if;
    perform core.fn_emit_event('payment.exception', 'payment_intent', pi.id, pi.business_unit_id,
      jsonb_build_object('reference', pi.reference, 'kind', v_status, 'transaction_id', v_txn));
    return v_status;
  end if;

  insert into fin.payment_allocations (transaction_id, invoice_id, amount_kobo) values (v_txn, inv.id, p_amount_kobo);
  if pi.status = 'expired' then
    insert into fin.payment_exceptions (intent_id, transaction_id, business_unit_id, kind, expected_amount_kobo, received_amount_kobo)
    values (pi.id, v_txn, pi.business_unit_id, 'paid_after_expiry', pi.expected_amount_kobo, p_amount_kobo);
  end if;
  perform fin.fn_payment_intent_transition(pi.id, 'succeeded', 'verified');
  perform core.fn_emit_event('payment.succeeded', 'invoice', inv.id, inv.business_unit_id,
    jsonb_build_object('order_id', inv.order_id, 'intent_id', pi.id, 'transaction_id', v_txn, 'reference', pi.reference,
      'amount_kobo', p_amount_kobo, 'currency', p_currency, 'late', pi.status = 'expired'));
  return case when pi.status = 'expired' then 'allocated_late' else 'allocated' end;
end $$;

-- FND-PAY-08
create or replace function fin.fn_expire_intents() returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int := 0;
  r record;
begin
  for r in select id from fin.payment_intents where status in ('created', 'pending') and expires_at <= now() for update skip locked loop
    perform fin.fn_payment_intent_transition(r.id, 'expired', '24 hours without result');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function fin.fn_intents_to_reverify(p_limit int default 50) returns table (intent_id uuid, reference text, provider text)
language sql security definer set search_path = '' as $$
  update fin.payment_intents u set last_verified_at = now()
  where u.id in (select c.id from fin.payment_intents c
               where c.status = 'pending' and c.created_at < now() - interval '10 minutes'
                 and (c.last_verified_at is null or c.last_verified_at < now() - interval '10 minutes')
               order by c.created_at limit p_limit for update skip locked)
  returning u.id, u.reference, u.provider
$$;

-- FND-PAY-09: refunds never exceed the refundable balance and never delete the original transaction.
create or replace function fin.fn_request_refund(p_invoice uuid, p_amount_kobo bigint, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv fin.invoices;
  b record;
  v_txn uuid;
  v_id uuid;
begin
  select * into inv from fin.invoices where id = p_invoice for update;
  if inv.id is null then perform core.raise_error('NOT_FOUND', 'Invoice not found.'); end if;
  perform core.require_permission('finance.refund.request', inv.business_unit_id);
  if p_amount_kobo is null or p_amount_kobo <= 0 then perform core.raise_error('VALIDATION_FAILED', 'Amount must be more than zero.'); end if;
  if nullif(trim(p_reason), '') is null or char_length(trim(p_reason)) < 3 then perform core.raise_error('VALIDATION_FAILED', 'Add a reason.'); end if;
  select * into b from fin.invoice_balance where invoice_id = inv.id;
  if p_amount_kobo > b.refundable_kobo then
    perform core.raise_error('REFUND_EXCEEDS_BALANCE', format('You can refund up to %s kobo.', b.refundable_kobo));
  end if;
  -- Refund against the latest successful transaction with enough unrefunded money on this invoice.
  select al.transaction_id into v_txn
  from fin.payment_allocations al join fin.payment_transactions t on t.id = al.transaction_id
  where al.invoice_id = inv.id and t.status = 'succeeded'
    and al.amount_kobo - coalesce((select sum(r.amount_kobo) from fin.refunds r where r.transaction_id = al.transaction_id
                                   and r.invoice_id = inv.id and r.status not in ('failed', 'rejected')), 0) >= p_amount_kobo
  order by t.created_at desc limit 1;
  if v_txn is null then
    perform core.raise_error('REFUND_EXCEEDS_BALANCE', 'Split this refund across payments: no single payment covers it.');
  end if;
  insert into fin.refunds (transaction_id, invoice_id, business_unit_id, amount_kobo, currency, reason, requested_by)
  values (v_txn, inv.id, inv.business_unit_id, p_amount_kobo, inv.currency, trim(p_reason), auth.uid()) returning id into v_id;
  perform audit.fn_log('refund.requested', 'refund', v_id, inv.business_unit_id, jsonb_build_object('invoice_id', inv.id, 'amount_kobo', p_amount_kobo));
  perform core.fn_emit_event('refund.requested', 'refund', v_id, inv.business_unit_id,
    jsonb_build_object('invoice_id', inv.id, 'amount_kobo', p_amount_kobo));
  return v_id;
end $$;

create or replace function fin.fn_decide_refund(p_refund uuid, p_approve boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r fin.refunds;
  v_to text := case when p_approve then 'approved' else 'rejected' end;
begin
  select * into r from fin.refunds where id = p_refund for update;
  if r.id is null then perform core.raise_error('NOT_FOUND', 'Refund not found.'); end if;
  perform core.require_permission('finance.refund.approve', r.business_unit_id);
  if r.status <> 'requested' then perform core.raise_error('INVALID_TRANSITION', 'This refund was already decided.'); end if;
  update fin.refunds set status = v_to, approved_by = auth.uid(), decided_at = now() where id = r.id;
  if p_approve then
    perform fin.fn_payment_intent_transition(t.intent_id, 'refund_pending', 'refund approved')
    from fin.payment_transactions t join fin.payment_intents pi on pi.id = t.intent_id
    where t.id = r.transaction_id and pi.status = 'succeeded';
  end if;
  perform audit.fn_log('refund.' || v_to, 'refund', r.id, r.business_unit_id, jsonb_build_object('amount_kobo', r.amount_kobo));
  perform core.fn_emit_event('refund.' || v_to, 'refund', r.id, r.business_unit_id, jsonb_build_object('invoice_id', r.invoice_id));
  return v_to;
end $$;

-- Server worker: provider accepted or finished the refund.
create or replace function fin.fn_complete_refund(p_refund uuid, p_success boolean, p_provider_refund_id text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r fin.refunds;
begin
  select * into r from fin.refunds where id = p_refund for update;
  if r.id is null then perform core.raise_error('NOT_FOUND'); end if;
  if r.status in ('succeeded', 'failed') then return; end if;
  if r.status not in ('approved', 'processing') then perform core.raise_error('INVALID_TRANSITION', 'Refund is not approved.'); end if;
  update fin.refunds set status = case when p_success then 'succeeded' else 'failed' end, completed_at = now(),
    provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id) where id = r.id;
  perform fin.fn_payment_intent_transition(t.intent_id, 'succeeded', 'refund settled')
  from fin.payment_transactions t join fin.payment_intents pi on pi.id = t.intent_id
  where t.id = r.transaction_id and pi.status = 'refund_pending'
    and not exists (select 1 from fin.refunds o where o.transaction_id = r.transaction_id and o.id <> r.id and o.status in ('approved', 'processing'));
  perform core.fn_emit_event(case when p_success then 'refund.succeeded' else 'refund.failed' end, 'refund', r.id, r.business_unit_id,
    jsonb_build_object('invoice_id', r.invoice_id, 'amount_kobo', r.amount_kobo));
end $$;

-- Grants: staff-facing functions check permissions inside; provider-facing ones are server only.
revoke execute on all functions in schema fin from public;
grant execute on function fin.fn_create_order(uuid, uuid, text, text, uuid, char), fin.fn_issue_invoice(uuid, fin.invoice_kind, bigint, timestamptz),
  fin.fn_void_invoice(uuid, text), fin.fn_create_payment_intent(uuid, text, text, uuid), fin.fn_request_refund(uuid, bigint, text),
  fin.fn_decide_refund(uuid, boolean), fin.derive_payment_status(bigint, bigint, bigint, boolean, boolean, boolean, boolean)
  to authenticated;
grant execute on all functions in schema fin to service_role;
