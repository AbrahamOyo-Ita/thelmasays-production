-- FND-PAY-10 (D-034): pay by bank transfer, upload the receipt, staff confirm against the bank and enter the amount
-- that actually arrived. Nothing counts as paid until a person with finance.offline.approve confirms it. Approval
-- writes an ordinary payment transaction and allocation, so balances, the Today view and booking confirmation
-- treat it exactly like a card payment.

-- ---------------------------------------------------------------- bank accounts customers pay into (none seeded)
create table fin.bank_accounts (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid references core.business_units (id), -- null = every business
  bank_name text not null check (char_length(bank_name) between 2 and 80),
  account_name text not null check (char_length(account_name) between 2 and 120),
  account_number text not null check (account_number ~ '^[0-9]{10}$'), -- NUBAN
  is_active boolean not null default true,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger bank_accounts_updated before update on fin.bank_accounts for each row execute function core.tg_set_updated_at();
alter table fin.bank_accounts enable row level security;
revoke all on fin.bank_accounts from public, anon, authenticated;
grant select on fin.bank_accounts to authenticated;
grant all on fin.bank_accounts to service_role;
create policy bank_accounts_read on fin.bank_accounts for select to authenticated using (
  core.auth_has_permission('finance.read', business_unit_id) or core.auth_has_permission('settings.manage', business_unit_id)
  or (business_unit_id is null and exists (select 1 from core.auth_units_with('finance.read'))));

create or replace function fin.fn_save_bank_account(p_id uuid, p_unit uuid, p_bank text, p_name text, p_number text, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_number text := regexp_replace(coalesce(p_number, ''), '\s', '', 'g');
begin
  perform core.require_permission('finance.offline.approve', p_unit);
  if v_number !~ '^[0-9]{10}$' then perform core.raise_error('VALIDATION_FAILED', 'Enter the 10-digit account number.'); end if;
  if p_id is null then
    insert into fin.bank_accounts (business_unit_id, bank_name, account_name, account_number, is_active, created_by)
    values (p_unit, trim(p_bank), trim(p_name), v_number, coalesce(p_active, true), auth.uid()) returning id into v_id;
  else
    update fin.bank_accounts set business_unit_id = p_unit, bank_name = trim(p_bank), account_name = trim(p_name),
      account_number = v_number, is_active = coalesce(p_active, true)
    where id = p_id returning id into v_id;
    if v_id is null then perform core.raise_error('NOT_FOUND', 'Bank account not found.'); end if;
  end if;
  perform audit.fn_log('bank_account.saved', 'bank_account', v_id, p_unit, jsonb_build_object('active', coalesce(p_active, true)));
  return v_id;
end $$;

-- Accounts shown for an invoice: that business's own accounts first, else the shared ones.
create or replace function fin.accounts_for_unit(p_unit uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('bank', a.bank_name, 'name', a.account_name, 'number', a.account_number)
                            order by a.business_unit_id nulls last, a.created_at), '[]'::jsonb)
  from fin.bank_accounts a
  where a.is_active and (a.business_unit_id = p_unit
    or (a.business_unit_id is null and not exists (select 1 from fin.bank_accounts b where b.is_active and b.business_unit_id = p_unit)))
$$;

-- ---------------------------------------------------------------- transfer claims
create type fin.transfer_status as enum ('submitted', 'approved', 'rejected');

create table fin.bank_transfers (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^TRF-[2-9A-Z]{7}$'),
  invoice_id uuid not null references fin.invoices (id),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  currency char(3) not null,
  expected_amount_kobo bigint not null check (expected_amount_kobo > 0), -- outstanding when submitted
  claimed_amount_kobo bigint check (claimed_amount_kobo > 0),             -- what the customer says they sent
  paid_on date,
  payer_name text check (char_length(payer_name) <= 120),
  receipt_path text not null check (receipt_path ~ '^receipts/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'),
  receipt_type text not null check (receipt_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  receipt_bytes int not null check (receipt_bytes between 1 and 4194304),
  status fin.transfer_status not null default 'submitted',
  received_amount_kobo bigint check (received_amount_kobo > 0),           -- entered by staff from the bank app
  received_on date,
  bank_reference text check (char_length(bank_reference) <= 120),
  decision_note text check (char_length(decision_note) <= 500),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  transaction_id uuid unique references fin.payment_transactions (id),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  check (status <> 'approved' or (transaction_id is not null and received_amount_kobo is not null)),
  check (status <> 'rejected' or decision_note is not null)
);
create index bank_transfers_queue_idx on fin.bank_transfers (business_unit_id, created_at) where status = 'submitted';
create index bank_transfers_invoice_idx on fin.bank_transfers (invoice_id);

create table fin.bank_transfer_transitions (
  from_status fin.transfer_status not null,
  to_status fin.transfer_status not null,
  primary key (from_status, to_status)
);
insert into fin.bank_transfer_transitions values ('submitted', 'approved'), ('submitted', 'rejected');

create table fin.bank_transfer_history (
  id uuid primary key default core.uuid_v7(),
  transfer_id uuid not null references fin.bank_transfers (id),
  from_status fin.transfer_status,
  to_status fin.transfer_status not null,
  actor_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index bank_transfer_history_idx on fin.bank_transfer_history (transfer_id, created_at);

alter table fin.bank_transfers enable row level security;
alter table fin.bank_transfer_transitions enable row level security;
alter table fin.bank_transfer_history enable row level security;
revoke all on fin.bank_transfers, fin.bank_transfer_transitions, fin.bank_transfer_history from public, anon, authenticated;
grant select on fin.bank_transfers, fin.bank_transfer_history to authenticated;
grant all on fin.bank_transfers, fin.bank_transfer_transitions, fin.bank_transfer_history to service_role;
create policy bank_transfers_read on fin.bank_transfers for select to authenticated
  using (core.auth_has_permission('finance.read', business_unit_id) or core.auth_is_owner_of_customer(customer_id));
create policy bank_transfer_history_read on fin.bank_transfer_history for select to authenticated
  using (exists (select 1 from fin.bank_transfers t where t.id = transfer_id));

-- The only status writer (CLAUDE.md rule 4): history plus a domain event with IDs only, in the caller's transaction.
create or replace function fin.fn_bank_transfer_transition(p_transfer uuid, p_to fin.transfer_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t fin.bank_transfers;
begin
  select * into t from fin.bank_transfers where id = p_transfer for update;
  if t.id is null then perform core.raise_error('NOT_FOUND', 'Transfer not found.'); end if;
  if not exists (select 1 from fin.bank_transfer_transitions where from_status = t.status and to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', 'This transfer was already ' || t.status::text || '.');
  end if;
  update fin.bank_transfers set status = p_to where id = t.id;
  insert into fin.bank_transfer_history (transfer_id, from_status, to_status, actor_id, note) values (t.id, t.status, p_to, auth.uid(), p_note);
  perform core.fn_emit_event('bank_transfer.' || p_to::text, 'bank_transfer', t.id, t.business_unit_id,
    jsonb_build_object('reference', t.reference, 'invoice_id', t.invoice_id, 'customer_id', t.customer_id));
end $$;
revoke execute on function fin.fn_bank_transfer_transition(uuid, fin.transfer_status, text) from public, authenticated;

-- Server only: the server has already checked the guest link or the signed-in customer owns the invoice.
create or replace function fin.fn_submit_bank_transfer(
  p_invoice uuid, p_receipt_path text, p_receipt_type text, p_receipt_bytes int,
  p_claimed_kobo bigint, p_paid_on date, p_payer_name text, p_idempotency_key uuid
) returns table (transfer_id uuid, reference text, created boolean)
language plpgsql security definer set search_path = '' as $$
declare
  inv fin.invoices;
  bal fin.invoice_balance;
  v_existing fin.bank_transfers;
  v_id uuid;
  v_ref text;
begin
  perform pg_advisory_xact_lock(hashtextextended('idem:' || p_idempotency_key::text, 0));
  select * into v_existing from fin.bank_transfers where idempotency_key = p_idempotency_key;
  if v_existing.id is not null then
    if v_existing.invoice_id <> p_invoice then perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This upload key was used for another invoice.'); end if;
    return query select v_existing.id, v_existing.reference, false;
    return;
  end if;
  select * into inv from fin.invoices where id = p_invoice for update;
  if inv.id is null then perform core.raise_error('NOT_FOUND', 'Invoice not found.'); end if;
  if inv.status = 'void' then perform core.raise_error('VALIDATION_FAILED', 'This invoice was cancelled. Contact us before paying.'); end if;
  select * into bal from fin.invoice_balance where invoice_id = inv.id;
  if bal.outstanding_kobo <= 0 then perform core.raise_error('INVOICE_SETTLED', 'This invoice is already paid in full.'); end if;
  if p_paid_on is not null and (p_paid_on > (now() at time zone 'Africa/Lagos')::date or p_paid_on < (now() at time zone 'Africa/Lagos')::date - 60) then
    perform core.raise_error('VALIDATION_FAILED', 'Enter the date you made the transfer.');
  end if;
  loop
    v_ref := 'TRF-' || core.random_code(7);
    exit when not exists (select 1 from fin.bank_transfers where fin.bank_transfers.reference = v_ref);
  end loop;
  insert into fin.bank_transfers (reference, invoice_id, business_unit_id, customer_id, currency, expected_amount_kobo, claimed_amount_kobo,
    paid_on, payer_name, receipt_path, receipt_type, receipt_bytes, idempotency_key)
  values (v_ref, inv.id, inv.business_unit_id, inv.customer_id, inv.currency, bal.outstanding_kobo, p_claimed_kobo,
    p_paid_on, nullif(trim(p_payer_name), ''), p_receipt_path, p_receipt_type, p_receipt_bytes, p_idempotency_key)
  returning id into v_id;
  insert into fin.bank_transfer_history (transfer_id, from_status, to_status, actor_id) values (v_id, null, 'submitted', auth.uid());
  perform core.fn_emit_event('bank_transfer.submitted', 'bank_transfer', v_id, inv.business_unit_id,
    jsonb_build_object('reference', v_ref, 'invoice_id', inv.id, 'customer_id', inv.customer_id));
  perform audit.fn_log('bank_transfer.submitted', 'bank_transfer', v_id, inv.business_unit_id, '{}', 'guest');
  return query select v_id, v_ref, true;
end $$;

-- Staff confirm what reached the bank. The staff-entered amount is the truth; the receipt is only evidence.
create or replace function fin.fn_approve_bank_transfer(p_transfer uuid, p_received_kobo bigint, p_received_on date,
  p_bank_reference text default null, p_note text default null)
returns table (transaction_id uuid, allocated_kobo bigint, excess_kobo bigint)
language plpgsql security definer set search_path = '' as $$
declare
  t fin.bank_transfers;
  inv fin.invoices;
  bal fin.invoice_balance;
  v_txn uuid;
  v_alloc bigint;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  select * into t from fin.bank_transfers where id = p_transfer for update;
  if t.id is null then perform core.raise_error('NOT_FOUND', 'Transfer not found.'); end if;
  perform core.require_permission('finance.offline.approve', t.business_unit_id);
  if t.status <> 'submitted' then perform core.raise_error('INVALID_TRANSITION', 'This transfer was already ' || t.status::text || '.'); end if;
  if p_received_kobo is null or p_received_kobo <= 0 or p_received_kobo > 100000000000 then
    perform core.raise_error('VALIDATION_FAILED', 'Enter the amount that reached the account.');
  end if;
  if p_received_on is null or p_received_on > v_today or p_received_on < v_today - 90 then
    perform core.raise_error('VALIDATION_FAILED', 'Enter the date the money arrived.');
  end if;

  select * into inv from fin.invoices where id = t.invoice_id for update;
  select * into bal from fin.invoice_balance where invoice_id = inv.id;

  insert into fin.payment_transactions (business_unit_id, provider, provider_transaction_id, reference, amount_kobo, currency, status,
    channel, paid_at, verified_at, raw)
  values (t.business_unit_id, 'bank_transfer', t.id::text, t.reference, p_received_kobo, t.currency, 'succeeded', 'bank_transfer',
    (p_received_on + time '12:00') at time zone 'Africa/Lagos', now(),
    jsonb_build_object('bank_transfer_id', t.id, 'approved_by', auth.uid()))
  returning id into v_txn;

  -- Never allocate more than is owed. Anything extra waits in exceptions for a refund or credit decision.
  v_alloc := case when inv.status = 'void' then 0 else least(p_received_kobo, greatest(bal.outstanding_kobo, 0)) end;
  if v_alloc > 0 then
    insert into fin.payment_allocations (transaction_id, invoice_id, amount_kobo) values (v_txn, inv.id, v_alloc);
  end if;
  if p_received_kobo > v_alloc then
    insert into fin.payment_exceptions (transaction_id, business_unit_id, kind, expected_amount_kobo, received_amount_kobo, expected_currency, received_currency)
    values (v_txn, t.business_unit_id, case when inv.status = 'void' then 'invoice_void' else 'amount_mismatch' end,
      greatest(bal.outstanding_kobo, 0), p_received_kobo, t.currency, t.currency);
  end if;

  update fin.bank_transfers set received_amount_kobo = p_received_kobo, received_on = p_received_on,
    bank_reference = nullif(trim(p_bank_reference), ''), decision_note = nullif(trim(p_note), ''),
    decided_by = auth.uid(), decided_at = now(), transaction_id = v_txn
  where id = t.id;
  perform fin.fn_bank_transfer_transition(t.id, 'approved', p_note);
  perform core.fn_emit_event('payment.succeeded', 'invoice', inv.id, inv.business_unit_id,
    jsonb_build_object('order_id', inv.order_id, 'transaction_id', v_txn, 'reference', t.reference,
      'amount_kobo', v_alloc, 'currency', t.currency, 'channel', 'bank_transfer'));
  perform audit.fn_log('bank_transfer.approved', 'bank_transfer', t.id, t.business_unit_id,
    jsonb_build_object('received_kobo', p_received_kobo, 'allocated_kobo', v_alloc));
  return query select v_txn, v_alloc, p_received_kobo - v_alloc;
end $$;

create or replace function fin.fn_reject_bank_transfer(p_transfer uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t fin.bank_transfers;
begin
  select * into t from fin.bank_transfers where id = p_transfer for update;
  if t.id is null then perform core.raise_error('NOT_FOUND', 'Transfer not found.'); end if;
  perform core.require_permission('finance.offline.approve', t.business_unit_id);
  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    perform core.raise_error('VALIDATION_FAILED', 'Tell the customer why, so they know what to do next.');
  end if;
  update fin.bank_transfers set decision_note = trim(p_reason), decided_by = auth.uid(), decided_at = now() where id = t.id;
  perform fin.fn_bank_transfer_transition(t.id, 'rejected', trim(p_reason));
  perform audit.fn_log('bank_transfer.rejected', 'bank_transfer', t.id, t.business_unit_id, '{}');
end $$;

-- Who to tell about a new transfer (server only): staff who can approve it.
create or replace function fin.fn_transfer_approver_emails(p_unit uuid) returns table (email text, full_name text)
language sql stable security definer set search_path = '' as $$
  select distinct u.email::text, p.full_name
  from core.staff_memberships m
  join core.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'finance.offline.approve'
  join auth.users u on u.id = m.user_id
  left join core.profiles p on p.id = m.user_id
  where (m.business_unit_id is null or m.business_unit_id = p_unit) and u.email is not null
$$;

-- ---------------------------------------------------------------- guest pay links (D-031 tokens, record type 'invoice')
alter table core.guest_tokens drop constraint guest_tokens_record_type_check;
alter table core.guest_tokens add constraint guest_tokens_record_type_check check (record_type in ('enquiry', 'invoice'));

create or replace function core.fn_issue_guest_token(p_record_type text, p_record_id uuid, p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_record_type = 'enquiry' and not exists (select 1 from crm.enquiries where id = p_record_id) then
    perform core.raise_error('NOT_FOUND', 'Record not found.');
  end if;
  if p_record_type = 'invoice' and not exists (select 1 from fin.invoices where id = p_record_id) then
    perform core.raise_error('NOT_FOUND', 'Record not found.');
  end if;
  insert into core.guest_tokens (record_type, record_id, token_hash) values (p_record_type, p_record_id, p_token_hash)
  returning id into v_id;
  return v_id;
end $$;

-- Staff who can write invoices may create a pay link to send to the customer.
create or replace function fin.fn_issue_invoice_link(p_invoice uuid, p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
begin
  select business_unit_id into v_unit from fin.invoices where id = p_invoice;
  if v_unit is null then perform core.raise_error('NOT_FOUND', 'Invoice not found.'); end if;
  if not (core.auth_has_permission('finance.invoice.write', v_unit) or core.auth_has_permission('quote.write', v_unit)) then
    perform core.raise_error('FORBIDDEN', 'You do not have permission to do that.');
  end if;
  perform audit.fn_log('invoice.link_issued', 'invoice', p_invoice, v_unit, '{}');
  return core.fn_issue_guest_token('invoice', p_invoice, p_token_hash);
end $$;

-- What a guest with the link may see: the bill, where to pay, and the state of their uploads. No personal data.
create or replace function core.fn_guest_invoice(p_number text, p_token_hash bytea)
returns table (invoice_id uuid, number text, unit_name text, description text, currency char(3), total_kobo bigint,
               outstanding_kobo bigint, payment_status text, invoice_status text, accounts jsonb, transfers jsonb, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_token core.guest_tokens;
begin
  select t.* into v_token from core.guest_tokens t join fin.invoices i on i.id = t.record_id and t.record_type = 'invoice'
  where t.token_hash = p_token_hash and i.number = upper(p_number) and t.revoked_at is null and t.expires_at > now();
  if v_token.id is null then return; end if;
  update core.guest_tokens set last_used_at = now() where id = v_token.id;
  return query
    select i.id, i.number, u.name, o.description, i.currency, b.total_kobo, b.outstanding_kobo, b.payment_status::text, i.status::text,
           fin.accounts_for_unit(i.business_unit_id),
           coalesce((select jsonb_agg(jsonb_build_object('reference', bt.reference, 'status', bt.status, 'submittedAt', bt.created_at,
                       'receivedKobo', bt.received_amount_kobo::text, 'note', case when bt.status = 'rejected' then bt.decision_note end)
                     order by bt.created_at desc)
                     from fin.bank_transfers bt where bt.invoice_id = i.id), '[]'::jsonb),
           v_token.expires_at
    from fin.invoices i
    join core.business_units u on u.id = i.business_unit_id
    join fin.billable_orders o on o.id = i.order_id
    join fin.invoice_balance b on b.invoice_id = i.id
    where i.id = v_token.record_id;
end $$;

revoke execute on function fin.fn_save_bank_account(uuid, uuid, text, text, text, boolean), fin.accounts_for_unit(uuid),
  fin.fn_submit_bank_transfer(uuid, text, text, int, bigint, date, text, uuid), fin.fn_approve_bank_transfer(uuid, bigint, date, text, text),
  fin.fn_reject_bank_transfer(uuid, text), fin.fn_transfer_approver_emails(uuid), fin.fn_issue_invoice_link(uuid, bytea),
  core.fn_guest_invoice(text, bytea) from public;
grant execute on function fin.fn_save_bank_account(uuid, uuid, text, text, text, boolean), fin.fn_approve_bank_transfer(uuid, bigint, date, text, text),
  fin.fn_reject_bank_transfer(uuid, text), fin.fn_issue_invoice_link(uuid, bytea) to authenticated, service_role;
grant execute on function fin.fn_submit_bank_transfer(uuid, text, text, int, bigint, date, text, uuid),
  fin.fn_transfer_approver_emails(uuid), fin.accounts_for_unit(uuid) to service_role;
grant execute on function core.fn_guest_invoice(text, bytea) to anon, authenticated, service_role;
