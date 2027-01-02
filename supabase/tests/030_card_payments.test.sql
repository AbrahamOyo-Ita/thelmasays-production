-- D-082: who may move refunds and record disputes. Behaviour is covered in tests/integration/card-payments.test.ts.
begin;
select plan(12);
select tests.remember('fin', tests.create_user('cp-fin@example.test', 'Finance'));
select tests.remember('owner', tests.create_user('cp-owner@example.test', 'Owner'));
select tests.grant_role(tests.id('fin'), 'finance_officer');
select tests.grant_role(tests.id('owner'), 'owner');

select tests.act_as(tests.id('owner'), 'aal2');
select throws_ok('select fin.fn_refund_processing(gen_random_uuid())', '42501', null, 'denied: owner cannot move a refund by hand');
select throws_ok('select fin.fn_refund_needs_attention(gen_random_uuid())', '42501', null, 'denied: owner cannot flag a refund');
select throws_ok('select fin.fn_record_dispute(''paystack'', ''PAY-AAAAAAAA'', ''1'', ''won'', 1)', '42501', null, 'denied: owner cannot record a dispute');
select throws_ok('select fin.fn_settle_verified_transaction(''paystack'', ''PAY-AAAAAAAA'', ''1'', 1, ''NGN'', ''success'', now(), ''card'', ''{}'')', '42501', null,
  'denied: no person can settle a payment');
select tests.reset_role();
select tests.act_as(tests.id('fin'), 'aal2');
select throws_ok('select fin.fn_record_dispute(''paystack'', ''PAY-AAAAAAAA'', ''1'', ''won'', 1)', '42501', null, 'denied: finance cannot record a dispute');
select throws_ok('select * from fin.fn_intents_to_reverify()', '42501', null, 'denied: finance cannot run the re-verify job');
select tests.reset_role();

select tests.act_as_service();
select throws_ok('select fin.fn_refund_processing(gen_random_uuid())', 'P0002', 'NOT_FOUND', 'unknown refund');
select is(fin.fn_refund_needs_attention(gen_random_uuid()), false, 'nothing to flag');
select is(fin.fn_record_dispute('paystack', 'PAY-AAAAAAAA', '1', 'open', 1), 'unknown_transaction', 'a dispute on a payment we never took changes nothing');
select throws_ok('select fin.fn_record_dispute(''paystack'', ''PAY-AAAAAAAA'', ''1'', ''maybe'', 1)', null, null, 'unknown dispute status refused');
select is(fin.fn_settle_verified_transaction('paystack', 'PAY-AAAAAAAA', '1', 1, 'NGN', 'success', now(), 'card', '{}'), 'unknown_reference', 'unknown reference is queued');
select tests.reset_role();
select is((select count(*)::int from ntf.rules where event_type in ('payment.disputed', 'refund.failed', 'refund.needs_attention') and active), 3, 'staff are alerted');
select * from finish();
rollback;
