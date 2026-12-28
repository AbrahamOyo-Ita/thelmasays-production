begin;
select plan(21);

select tests.remember('owner', tests.create_user('owner@example.test', 'Owner'));
select tests.remember('cc_mgr', tests.create_user('cc@example.test', 'CC Manager'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.grant_role(tests.id('cc_mgr'), 'unit_manager', 'crystal-clean');

-- audit: append only for everyone, including the owner of the table
select isnt(audit.fn_log('settings.changed', 'setting', null, null, '{"key":"sla"}'), null, 'fn_log writes a row');
select throws_ok($$ update audit.log set action = 'x.y' $$, '42501', 'AUDIT_APPEND_ONLY', 'audit rows cannot be updated');
select throws_ok($$ delete from audit.log $$, '42501', 'AUDIT_APPEND_ONLY', 'audit rows cannot be deleted');
select throws_ok($$ truncate audit.log $$, '42501', 'AUDIT_APPEND_ONLY', 'audit log cannot be truncated');

select tests.act_as(tests.id('cc_mgr'));
select is((select count(*)::int from audit.log), 0, 'denied: staff without audit.read see no audit rows');
select throws_ok($$ insert into audit.log (actor_type, action) values ('user', 'fake.entry') $$, '42501', null,
  'denied: staff cannot insert audit rows directly');
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select ok((select count(*)::int from audit.log) >= 1, 'owner reads the audit log');
select tests.reset_role();

-- events (start from an empty outbox: seed migrations such as D-065 leave deliveries of their own)
delete from core.event_deliveries;
select isnt(core.fn_emit_event('enquiry.created', 'enquiry', core.uuid_v7(), tests.unit('crystal-clean'), '{"reference":"CC-7K3Q9"}'),
  null, 'fn_emit_event writes an event');
select throws_ok($$ select core.fn_emit_event('enquiry.created', 'enquiry', core.uuid_v7(), null, '{"email":"a@b.c"}') $$,
  '23514', null, 'PII key in payload is rejected');
select throws_ok($$ select core.fn_emit_event('enquiry.created', 'enquiry', core.uuid_v7(), null, '{"x":{"Phone":"080"}}') $$,
  '23514', null, 'nested PII key in payload is rejected (case insensitive)');
select throws_ok($$ select core.fn_emit_event('enquiry.created', 'enquiry', core.uuid_v7(), null, '{"items":[{"note":"hi"}]}') $$,
  '23514', null, 'PII key inside an array is rejected');
select throws_ok($$ update core.domain_events set version = 2 $$, '42501', 'EVENTS_IMMUTABLE', 'events cannot be changed');
select is((select count(*)::int from core.event_deliveries where status = 'pending'), 1, 'each event fans out to its consumers');

select tests.act_as(tests.id('owner'), 'aal2');
select throws_ok($$ select count(*) from core.domain_events $$, '42501', null, 'denied: no signed-in user reads raw events');
select throws_ok($$ select core.fn_emit_event('enquiry.created', 'enquiry', core.uuid_v7()) $$, '42501', null,
  'denied: users cannot emit events directly');
select tests.reset_role();

-- worker: claim, fail with backoff, dead letter after the last retry
select is((select count(*)::int from core.fn_claim_events('notification_router')), 1, 'worker claims the ready event');
select is((select count(*)::int from core.fn_claim_events('notification_router')), 0, 'a claimed event is not handed out twice');
select tests.remember('ev', (select event_id from core.event_deliveries limit 1));
select is(core.fn_fail_event('notification_router', tests.id('ev'), 'provider timeout'), 'pending', 'first failure goes back to pending');
select ok((select next_attempt_at > now() + interval '50 seconds' from core.event_deliveries where event_id = tests.id('ev')),
  'retry waits for the backoff');
update core.event_deliveries set attempts = 5 where event_id = tests.id('ev');
select is(core.fn_fail_event('notification_router', tests.id('ev'), 'provider timeout'), 'dead', 'fifth failure dead-letters the event');
select is((select count(*)::int from core.dead_letter_events), 1, 'dead letters are visible for replay');

select * from finish();
rollback;
