begin;
select plan(23);

-- Setup as the server: a customer, an order and a ₦60,000 deposit invoice.
select tests.act_as_service();
select tests.remember('cust', (select customer_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Transfer Guest', 't10@example.test', null)));
select tests.remember('order', fin.fn_create_order(tests.unit('crystal-clean'), tests.id('cust'), 'Office clean deposit', 'booking', gen_random_uuid()));
select tests.remember('inv', fin.fn_issue_invoice(tests.id('order'), 'deposit', 6000000));
select tests.remember('order2', fin.fn_create_order(tests.unit('crystal-clean'), tests.id('cust'), 'Second order', 'booking', gen_random_uuid()));
select tests.remember('inv2', fin.fn_issue_invoice(tests.id('order2'), 'deposit', 2000000));

select tests.remember('t1', (select transfer_id from fin.fn_submit_bank_transfer(tests.id('inv'),
  'receipts/' || tests.id('inv') || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 120000, 6000000, current_date, 'A. Guest', '00000000-0000-4000-8000-0000000000a1')));
select is((select created from fin.fn_submit_bank_transfer(tests.id('inv'), 'receipts/' || tests.id('inv') || '/' || gen_random_uuid() || '.jpg',
  'image/jpeg', 120000, 6000000, current_date, 'A. Guest', '00000000-0000-4000-8000-0000000000a1')), false, 'same upload key returns the same transfer');
select is((select count(*)::int from fin.bank_transfers where invoice_id = tests.id('inv')), 1, 'double submit stores one transfer');
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('inv')), 'unpaid', 'an uploaded receipt is not money: still unpaid');
select throws_ok(format('select * from fin.fn_submit_bank_transfer(%L, %L, %L, 1, null, null, null, gen_random_uuid())', tests.id('inv'), 'receipts/../x.jpg', 'image/jpeg'),
  '23514', null, 'receipt path must be in the receipts folder with a safe name');
select tests.reset_role();

-- Roles
select tests.remember('owner', tests.create_user('o10@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('fin', tests.create_user('f10@example.test', 'Finance'));
select tests.grant_role(tests.id('fin'), 'finance_officer', 'crystal-clean');
select tests.remember('fin_co', tests.create_user('fc10@example.test', 'Finance Coaching'));
select tests.grant_role(tests.id('fin_co'), 'finance_officer', 'coaching');
select tests.remember('mgr', tests.create_user('m10@example.test', 'Manager'));
select tests.grant_role(tests.id('mgr'), 'unit_manager', 'crystal-clean');

-- Denied
select tests.act_as_anon();
select throws_ok(format('select * from fin.fn_submit_bank_transfer(%L, %L, %L, 1, null, null, null, gen_random_uuid())', tests.id('inv'), 'receipts/a/b.jpg', 'image/jpeg'),
  '42501', null, 'denied: anon cannot submit directly (the server checks the link first)');
select throws_ok('select * from fin.bank_transfers', '42501', null, 'denied: anon cannot read transfers');
select tests.reset_role();
select tests.act_as(tests.id('mgr'), 'aal2');
select is((select count(*)::int from fin.bank_transfers), 0, 'denied: a unit manager without finance access sees no transfers');
select throws_ok(format('select * from fin.fn_approve_bank_transfer(%L, 6000000, current_date)', tests.id('t1')), '42501', 'FORBIDDEN', 'denied: unit manager cannot approve');
select tests.reset_role();
select tests.act_as(tests.id('fin_co'), 'aal2');
select throws_ok(format('select * from fin.fn_approve_bank_transfer(%L, 6000000, current_date)', tests.id('t1')), '42501', 'FORBIDDEN', 'denied: finance for another business cannot approve');
select tests.reset_role();
select tests.act_as(tests.id('fin'), 'aal1');
select throws_ok(format('select * from fin.fn_approve_bank_transfer(%L, 6000000, current_date)', tests.id('t1')), '42501', 'FORBIDDEN', 'denied: approval needs two-step sign-in');
select tests.reset_role();

-- Allowed: finance officer confirms ₦50,000 actually arrived (customer said ₦60,000)
select tests.act_as(tests.id('fin'), 'aal2');
select is((select count(*)::int from fin.bank_transfers where status = 'submitted' and id = tests.id('t1')), 1, 'finance sees the transfer waiting');
select throws_ok(format('select * from fin.fn_approve_bank_transfer(%L, 0, current_date)', tests.id('t1')), 'P0001', 'VALIDATION_FAILED', 'amount is required');
select throws_ok(format('select * from fin.fn_approve_bank_transfer(%L, 5000000, %L)', tests.id('t1'), (now() at time zone 'Africa/Lagos')::date + 1), 'P0001', 'VALIDATION_FAILED', 'cannot be received in the future (Lagos date)');
select is((select allocated_kobo from fin.fn_approve_bank_transfer(tests.id('t1'), 5000000, current_date, 'NIP/123', null)), 5000000::bigint, 'staff amount is what counts');
select is((select paid_kobo from fin.invoice_balance where invoice_id = tests.id('inv')), 5000000::bigint, 'invoice shows ₦50,000 paid');
select is((select payment_status::text from fin.invoice_balance where invoice_id = tests.id('inv')), 'partially_paid', 'partially paid');
select throws_ok(format('select * from fin.fn_approve_bank_transfer(%L, 5000000, current_date)', tests.id('t1')), 'P0001', 'INVALID_TRANSITION', 'cannot approve twice');
select tests.reset_role();
select is((select count(*)::int from fin.bank_transfer_history where transfer_id = tests.id('t1')), 2, 'history: submitted then approved');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('t1') and type = 'bank_transfer.approved'), 1, 'one approved event');

-- Overpayment: allocate only what is owed, the rest waits as an exception
select tests.act_as_service();
select tests.remember('t2', (select transfer_id from fin.fn_submit_bank_transfer(tests.id('inv2'), 'receipts/' || tests.id('inv2') || '/' || gen_random_uuid() || '.pdf',
  'application/pdf', 5000, null, null, null, gen_random_uuid())));
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select is((select excess_kobo from fin.fn_approve_bank_transfer(tests.id('t2'), 2500000, current_date)), 500000::bigint, 'overpayment of ₦5,000 is not allocated');
select tests.reset_role();
select is((select count(*)::int from fin.payment_exceptions x join fin.bank_transfers t on t.transaction_id = x.transaction_id where t.id = tests.id('t2')), 1, 'overpayment waits in exceptions');

-- Guest link
select tests.act_as_service();
select lives_ok(format('select core.fn_issue_guest_token(%L, %L, extensions.digest(%L, %L))', 'invoice', tests.id('inv'), 'pay-1', 'sha256'), 'server issues a pay link');
select tests.reset_role();
create temp table nums as select id, number from fin.invoices where id in (tests.id('inv'), tests.id('inv2'));
grant select on nums to anon;
select tests.act_as_anon();
select is((select outstanding_kobo from core.fn_guest_invoice((select number from nums where id = tests.id('inv')), extensions.digest('pay-1', 'sha256'))),
  1000000::bigint, 'the link shows what is still owed');
select tests.reset_role();

select * from finish();
rollback;
