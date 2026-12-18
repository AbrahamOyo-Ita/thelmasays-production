begin;
select plan(46);

select tests.remember('fin', tests.create_user('fin@example.test', 'Finance'));
select tests.remember('fin2', tests.create_user('fin2@example.test', 'Finance 2'));
select tests.remember('cc_mgr', tests.create_user('cc@example.test', 'CC Manager'));
select tests.remember('ada_user', tests.create_user('ada@example.test', 'Ada'));
select tests.remember('stranger', tests.create_user('stranger@example.test', 'Stranger'));
select tests.grant_role(tests.id('fin'), 'finance_officer');
select tests.grant_role(tests.id('fin2'), 'finance_officer');
select tests.grant_role(tests.id('cc_mgr'), 'unit_manager', 'crystal-clean');

select tests.act_as_service();
select tests.remember('cust', (select customer_id from crm.fn_intake_enquiry('crystal-clean', 'deep_clean', 'web_form', 'Ada Obi',
  'ada@example.test', null)));
select tests.remember('order', fin.fn_create_order(tests.unit('crystal-clean'), tests.id('cust'), 'Deep clean', 'booking', '00000000-0000-4000-8000-000000000001'));
select is(fin.fn_create_order(tests.unit('crystal-clean'), tests.id('cust'), 'Deep clean', 'booking', '00000000-0000-4000-8000-000000000001'),
  tests.id('order'), 'one order per source record');
select tests.remember('dep', fin.fn_issue_invoice(tests.id('order'), 'deposit', 6000000));
select tests.remember('bal', fin.fn_issue_invoice(tests.id('order'), 'balance', 12500000));
select tests.reset_role();

select ok((select number ~ '^INV-20[0-9]{2}-0000\d{2}$' from fin.invoices where id = tests.id('dep')), 'invoice number format INV-YYYY-NNNNNN');
select isnt((select number from fin.invoices where id = tests.id('dep')), (select number from fin.invoices where id = tests.id('bal')),
  'invoice numbers are unique');
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('dep')), 'unpaid', 'new invoice is unpaid');
select is((select payment_status::text from fin.order_payment_status where order_id = tests.id('order')), 'unpaid', 'order is unpaid');
select is((select total_kobo from fin.order_payment_status where order_id = tests.id('order')), 18500000::bigint, 'order total is the sum of invoices');
select hasnt_column('fin', 'invoices', 'is_paid', 'no editable paid flag on invoices');
select hasnt_column('fin', 'invoices', 'payment_status', 'payment status is never stored');

-- FND-PAY-03: there is no way to pass an amount when starting checkout
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'fin' and p.proname = 'fn_create_payment_intent' and 'bigint'::regtype = any (p.proargtypes::regtype[])),
  0, 'fn_create_payment_intent takes no amount argument');

-- customer starts checkout for their own invoice
select tests.act_as(tests.id('ada_user'));
select isnt(crm.fn_link_my_customer(), null, 'customer links their account');
select tests.remember('pi1', (select intent_id from fin.fn_create_payment_intent(tests.id('dep'), 'paystack', 'card',
  '22222222-2222-4222-8222-222222222222')));
select is((select amount_kobo from fin.fn_create_payment_intent(tests.id('dep'), 'paystack', 'card', null)), 6000000::bigint,
  'amount comes from the invoice');
select is((select intent_id from fin.fn_create_payment_intent(tests.id('dep'), 'paystack', 'card', null)), tests.id('pi1'),
  'a second tap reuses the live intent');
select is((select count(*)::int from fin.invoices), 2, 'customer sees their own invoices');
select is((select count(*)::int from fin.payment_intents), 0, 'denied: customer cannot read intents directly');
select tests.reset_role();

select tests.act_as(tests.id('stranger'));
select throws_ok(format('select fin.fn_create_payment_intent(%L, ''paystack'')', tests.id('dep')), 'P0002', 'NOT_FOUND',
  'denied: another user cannot start checkout on this invoice');
select is((select count(*)::int from fin.invoices) + (select count(*)::int from fin.invoice_balance), 0, 'denied: another user sees no invoices');
select tests.reset_role();

select tests.act_as(tests.id('cc_mgr'), 'aal2');
select is((select count(*)::int from fin.invoices where customer_id = tests.id('cust')), 0, 'denied: unit manager sees no invoices without finance');
select throws_ok(format('select fin.fn_issue_invoice(%L, ''balance'', 100)', tests.id('order')), '42501', 'FORBIDDEN',
  'denied: unit manager cannot issue invoices');
select tests.reset_role();

select tests.act_as(tests.id('fin'), 'aal1');
select is((select count(*)::int from fin.invoices), 0, 'denied: finance without MFA sees nothing');
select tests.reset_role();

-- provider flow (service role)
select tests.act_as_service();
select lives_ok(format('select fin.fn_mark_intent_pending(%L, ''https://checkout.paystack.com/x'', ''ac_1'')', tests.id('pi1')),
  'intent moves to pending after initialise');
select tests.reset_role();
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('dep')), 'pending', 'pending intent shows Pending');

select tests.act_as_service();
select ok(fin.fn_record_webhook('paystack', 'charge.success:1001', 'charge.success'), 'first webhook receipt is recorded');
select ok(not fin.fn_record_webhook('paystack', 'charge.success:1001', 'charge.success'), 'replayed webhook is detected');

-- FND-PAY-07: amount mismatch never fulfils
select is(fin.fn_settle_verified_transaction('paystack', (select reference from fin.payment_intents where id = tests.id('pi1')),
  '1000', 5999900, 'NGN', 'success', now(), 'card', '{}'), 'amount_mismatch', 'short payment is an amount mismatch');
select tests.reset_role();
select is((select status::text from fin.payment_intents where id = tests.id('pi1')), 'exception', 'intent moves to exception');
select is((select paid_kobo from fin.invoice_balance where invoice_id = tests.id('dep')), 0::bigint, 'mismatch allocates nothing');
select is((select count(*)::int from fin.payment_exceptions where kind = 'amount_mismatch' and status = 'open'), 1, 'mismatch goes to the exception queue');

-- a fresh intent, then a verified success
select tests.act_as_service();
select tests.remember('pi2', (select intent_id from fin.fn_create_payment_intent(tests.id('dep'), 'paystack', 'card', null)));
select fin.fn_mark_intent_pending(tests.id('pi2'), 'https://checkout.paystack.com/y', 'ac_2');
select is(fin.fn_settle_verified_transaction('paystack', (select reference from fin.payment_intents where id = tests.id('pi2')),
  '1001', 6000000, 'NGN', 'success', now(), 'card', '{"id":1001}'), 'allocated', 'verified payment is allocated');
select matches(fin.fn_settle_verified_transaction('paystack', (select reference from fin.payment_intents where id = tests.id('pi2')),
  '1001', 6000000, 'NGN', 'success', now(), 'card', '{"id":1001}'), '^duplicate', 'the same provider transaction is never applied twice');
select tests.reset_role();
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('dep')), 'paid', 'deposit invoice is paid');
select is((select payment_status::text from fin.order_payment_status where order_id = tests.id('order')), 'partially_paid', 'order is partially paid');
select is((select count(*)::int from fin.payment_allocations where invoice_id = tests.id('dep')), 1, 'exactly one allocation');
select is((select count(*)::int from core.domain_events where type = 'payment.succeeded'), 1, 'payment.succeeded emitted once');
select throws_ok(format('select fin.fn_create_payment_intent(%L, ''paystack'')', tests.id('dep')), 'P0001', 'INVOICE_SETTLED',
  'a paid invoice cannot open a new checkout');
select throws_ok(format('select fin.fn_void_invoice(%L, ''mistake'')', tests.id('dep')), 'P0001', 'VALIDATION_FAILED',
  'an invoice with payments cannot be voided');

-- refunds (FND-PAY-09)
select tests.act_as(tests.id('fin'), 'aal2');
select throws_ok(format('select fin.fn_request_refund(%L, 6000001, ''Customer cancelled'')', tests.id('dep')), 'P0001', 'REFUND_EXCEEDS_BALANCE',
  'refund cannot exceed the paid amount');
select tests.remember('rf1', fin.fn_request_refund(tests.id('dep'), 2000000, 'Customer cancelled within policy'));
select throws_ok(format('select fin.fn_request_refund(%L, 4000001, ''Second refund'')', tests.id('dep')), 'P0001', 'REFUND_EXCEEDS_BALANCE',
  'pending refunds count against the refundable balance');
select tests.reset_role();
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('dep')), 'refund_pending', 'Refund pending');

select tests.act_as(tests.id('cc_mgr'), 'aal2');
select throws_ok(format('select fin.fn_decide_refund(%L, true)', tests.id('rf1')), '42501', 'FORBIDDEN', 'denied: manager cannot approve refunds');
select tests.reset_role();
select tests.act_as(tests.id('fin2'), 'aal2');
select is(fin.fn_decide_refund(tests.id('rf1'), true), 'approved', 'finance approves the refund');
select tests.reset_role();
select tests.act_as_service();
select fin.fn_complete_refund(tests.id('rf1'), true, 'rf_1');
select tests.reset_role();
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('dep')), 'partially_refunded', 'Partially refunded');
select is((select count(*)::int from fin.payment_transactions), 2, 'refunds never delete the original transaction');
select is((select status::text from fin.payment_intents where id = tests.id('pi2')), 'succeeded', 'intent returns to succeeded after refund');

-- expiry (FND-PAY-08)
select tests.act_as_service();
select tests.remember('pi3', (select intent_id from fin.fn_create_payment_intent(tests.id('bal'), 'paystack', 'card', null)));
select fin.fn_mark_intent_pending(tests.id('pi3'), 'https://checkout.paystack.com/z', 'ac_3');
select tests.reset_role();
update fin.payment_intents set expires_at = now() - interval '1 minute', created_at = now() - interval '25 hours' where id = tests.id('pi3');
select tests.act_as_service();
select is(fin.fn_expire_intents(), 1, 'intents expire after 24 hours');
select is(fin.fn_settle_verified_transaction('paystack', (select reference from fin.payment_intents where id = tests.id('pi3')),
  '1003', 12500000, 'NGN', 'success', now(), 'bank_transfer', '{}'), 'allocated_late', 'money after expiry is still recorded');
select tests.reset_role();
select is((select count(*)::int from fin.payment_exceptions where kind = 'paid_after_expiry'), 1, 'late payment is flagged for review');

select * from finish();
rollback;
