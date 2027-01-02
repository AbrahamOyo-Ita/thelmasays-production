-- D-082: card payments go live. FND-PAY-04, 05, 07, 08, 09.
-- Money that arrives twice is held for a person, lost webhooks are always found again, refunds reach the provider, and
-- chargebacks are recorded.

-- ---------------------------------------------------------------- exceptions and intent states
alter table fin.payment_exceptions drop constraint payment_exceptions_kind_check;
alter table fin.payment_exceptions add constraint payment_exceptions_kind_check check (kind in ('amount_mismatch', 'currency_mismatch',
  'unknown_reference', 'paid_after_expiry', 'invoice_void', 'client_amount_ignored', 'overpayment'));

-- A card that was declined and then charged the wrong amount on the same checkout must reach the queue, not an error.
insert into fin.intent_transitions values ('failed', 'exception');

-- ---------------------------------------------------------------- settlement: never allocate more than is owed
create or replace function fin.fn_settle_verified_transaction(
  p_provider text, p_reference text, p_provider_transaction_id text, p_amount_kobo bigint, p_currency char(3),
  p_provider_status text, p_paid_at timestamptz, p_channel text, p_raw jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pi fin.payment_intents;
  inv fin.invoices;
  v_txn uuid;
  v_existing fin.payment_transactions;
  v_status text;
  v_outstanding bigint;
  v_alloc bigint;
begin
  select * into pi from fin.payment_intents where reference = p_reference and provider = p_provider for update;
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
  select b.outstanding_kobo into v_outstanding from fin.invoice_balance b where b.invoice_id = inv.id;

  v_status := case
    when p_currency <> pi.currency then 'currency_mismatch'
    when p_amount_kobo <> pi.expected_amount_kobo then 'amount_mismatch'
    when inv.status = 'void' then 'invoice_void'
    -- Already paid another way (a bank transfer approved while the checkout was open): hold all of it.
    when v_outstanding <= 0 then 'overpayment'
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
    values (pi.id, v_txn, pi.business_unit_id, v_status, case when v_status = 'overpayment' then 0 else pi.expected_amount_kobo end,
      p_amount_kobo, pi.currency, p_currency);
    if pi.status <> 'exception' then perform fin.fn_payment_intent_transition(pi.id, 'exception', v_status); end if;
    perform core.fn_emit_event('payment.exception', 'payment_intent', pi.id, pi.business_unit_id,
      jsonb_build_object('reference', pi.reference, 'kind', v_status, 'transaction_id', v_txn));
    return v_status;
  end if;

  v_alloc := least(p_amount_kobo, v_outstanding);
  insert into fin.payment_allocations (transaction_id, invoice_id, amount_kobo) values (v_txn, inv.id, v_alloc);
  if p_amount_kobo > v_alloc then
    insert into fin.payment_exceptions (intent_id, transaction_id, business_unit_id, kind, expected_amount_kobo, received_amount_kobo,
      expected_currency, received_currency)
    values (pi.id, v_txn, pi.business_unit_id, 'overpayment', v_alloc, p_amount_kobo, pi.currency, p_currency);
    perform core.fn_emit_event('payment.exception', 'payment_intent', pi.id, pi.business_unit_id,
      jsonb_build_object('reference', pi.reference, 'kind', 'overpayment', 'transaction_id', v_txn));
  end if;
  if pi.status = 'expired' then
    insert into fin.payment_exceptions (intent_id, transaction_id, business_unit_id, kind, expected_amount_kobo, received_amount_kobo)
    values (pi.id, v_txn, pi.business_unit_id, 'paid_after_expiry', pi.expected_amount_kobo, p_amount_kobo);
  end if;
  perform fin.fn_payment_intent_transition(pi.id, 'succeeded', 'verified');
  perform core.fn_emit_event('payment.succeeded', 'invoice', inv.id, inv.business_unit_id,
    jsonb_build_object('order_id', inv.order_id, 'intent_id', pi.id, 'transaction_id', v_txn, 'reference', pi.reference,
      'amount_kobo', v_alloc, 'currency', p_currency, 'late', pi.status = 'expired'));
  return case when pi.status = 'expired' then 'allocated_late' else 'allocated' end;
end $$;

-- ---------------------------------------------------------------- re-verify (FND-PAY-08)
-- A checkout page stays usable after a declined card, and after we expire or replace the intent. If that later success
-- loses its webhook, only this job can find it, so closed intents are checked hourly for 48 hours as well.
create or replace function fin.fn_intents_to_reverify(p_limit int default 50) returns table (intent_id uuid, reference text, provider text)
language sql security definer set search_path = '' as $$
  update fin.payment_intents u set last_verified_at = now()
  where u.id in (select c.id from fin.payment_intents c
               where (c.status = 'pending' and c.created_at < now() - interval '10 minutes'
                      and (c.last_verified_at is null or c.last_verified_at < now() - interval '10 minutes'))
                  or (c.status in ('failed', 'expired') and c.authorization_url is not null and c.created_at > now() - interval '48 hours'
                      and (c.last_verified_at is null or c.last_verified_at < now() - interval '1 hour'))
               order by (c.status = 'pending') desc, c.last_verified_at nulls first, c.created_at limit p_limit for update skip locked)
  returning u.id, u.reference, u.provider
$$;
create index payment_intents_closed_recent_idx on fin.payment_intents (created_at) where status in ('failed', 'expired');

-- ---------------------------------------------------------------- refunds reach the provider (FND-PAY-09)
-- approved -> processing, and the provider's refund ID once known. Safe to repeat.
create or replace function fin.fn_refund_processing(p_refund uuid, p_provider_refund_id text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r fin.refunds;
begin
  select * into r from fin.refunds where id = p_refund for update;
  if r.id is null then perform core.raise_error('NOT_FOUND', 'Refund not found.'); end if;
  if r.status not in ('approved', 'processing') then return r.status; end if;
  update fin.refunds set status = 'processing', provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id) where id = r.id;
  if r.status = 'approved' then
    perform core.fn_emit_event('refund.processing', 'refund', r.id, r.business_unit_id, jsonb_build_object('invoice_id', r.invoice_id));
  end if;
  return 'processing';
end $$;

-- The provider needs the customer's bank details before it can pay. Staff are told once.
create or replace function fin.fn_refund_needs_attention(p_refund uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  r fin.refunds;
begin
  select * into r from fin.refunds where id = p_refund for update;
  if r.id is null or r.status <> 'processing' then return false; end if;
  if exists (select 1 from core.domain_events e where e.type = 'refund.needs_attention' and e.aggregate_id = r.id) then return false; end if;
  perform core.fn_emit_event('refund.needs_attention', 'refund', r.id, r.business_unit_id, jsonb_build_object('invoice_id', r.invoice_id));
  return true;
end $$;

-- ---------------------------------------------------------------- chargebacks
-- Called only with data fetched from the provider, never from the webhook body. A lost dispute takes the money back, so
-- it is recorded as a completed refund and the invoice balance stays true.
create or replace function fin.fn_record_dispute(p_provider text, p_reference text, p_dispute_id text, p_status text, p_amount_kobo bigint)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  t fin.payment_transactions;
  d fin.disputes;
  v_invoice uuid;
  v_back bigint;
  v_refund uuid;
begin
  if p_status not in ('open', 'won', 'lost') then perform core.raise_error('VALIDATION_FAILED', 'Unknown dispute status.'); end if;
  select * into t from fin.payment_transactions where provider = p_provider and reference = p_reference and status in ('succeeded', 'exception')
  order by created_at limit 1 for update;
  if t.id is null then return 'unknown_transaction'; end if;
  select * into d from fin.disputes where transaction_id = t.id and provider_dispute_id = p_dispute_id for update;
  if d.id is null then
    insert into fin.disputes (transaction_id, provider_dispute_id, amount_kobo)
    values (t.id, p_dispute_id, case when coalesce(p_amount_kobo, 0) > 0 then p_amount_kobo else t.amount_kobo end) returning * into d;
    perform audit.fn_log('payment.disputed', 'payment_transaction', t.id, t.business_unit_id, jsonb_build_object('amount_kobo', d.amount_kobo));
    perform core.fn_emit_event('payment.disputed', 'payment_transaction', t.id, t.business_unit_id, jsonb_build_object('reference', t.reference));
  end if;
  if p_status = 'open' or d.status <> 'open' then return d.status; end if;

  update fin.disputes set status = p_status, resolved_at = now() where id = d.id;
  if p_status = 'lost' then
    select al.invoice_id into v_invoice from fin.payment_allocations al where al.transaction_id = t.id limit 1;
    if v_invoice is not null then
      perform 1 from fin.invoices where id = v_invoice for update;
      select least(coalesce(nullif(p_amount_kobo, 0), d.amount_kobo), b.refundable_kobo) into v_back from fin.invoice_balance b where b.invoice_id = v_invoice;
      if v_back > 0 then
        insert into fin.refunds (transaction_id, invoice_id, business_unit_id, amount_kobo, currency, status, reason, decided_at, completed_at)
        values (t.id, v_invoice, t.business_unit_id, v_back, t.currency, 'succeeded', 'Chargeback accepted', now(), now()) returning id into v_refund;
      end if;
    end if;
  end if;
  perform audit.fn_log('payment.dispute_' || p_status, 'payment_transaction', t.id, t.business_unit_id, jsonb_build_object('refund_id', v_refund));
  perform core.fn_emit_event('payment.dispute_' || p_status, 'payment_transaction', t.id, t.business_unit_id, jsonb_build_object('reference', t.reference));
  return p_status;
end $$;

-- Server only.
revoke execute on function fin.fn_refund_processing(uuid, text), fin.fn_refund_needs_attention(uuid),
  fin.fn_record_dispute(text, text, text, text, bigint) from public, anon, authenticated;
grant execute on function fin.fn_refund_processing(uuid, text), fin.fn_refund_needs_attention(uuid),
  fin.fn_record_dispute(text, text, text, text, bigint) to service_role;

-- ---------------------------------------------------------------- staff alerts
insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('payment.disputed', 'payment', 'critical', 'permission', 'finance.read', 'Customer disputed a payment. {unit}.', 'Answer {reference} in Paystack before its deadline.', '/admin/finance'),
  ('refund.failed', 'refund', 'high', 'permission', 'finance.refund.approve', 'A refund did not go through. {unit}.', 'Tap to see Finance.', '/admin/finance'),
  ('refund.needs_attention', 'refund', 'high', 'permission', 'finance.refund.approve', 'A refund needs bank details. {unit}.', 'Open Refunds in Paystack to finish it.', '/admin/finance');
