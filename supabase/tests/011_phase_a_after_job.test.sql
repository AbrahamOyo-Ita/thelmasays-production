begin;
select plan(8);
select tests.remember('manager', tests.create_user('after-manager@example.test', 'Manager'));
select tests.remember('staff', tests.create_user('after-staff@example.test', 'Staff'));
select tests.remember('stranger', tests.create_user('after-stranger@example.test', 'Stranger'));
select tests.grant_role(tests.id('manager'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('staff'), 'field_staff', 'crystal-clean');
select tests.grant_role(tests.id('stranger'), 'field_staff', 'crystal-clean');
select tests.act_as_service();
select tests.remember('enquiry', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'deep', 'web_form',
  'Guest', 'after-guest@example.test', null)));
select tests.remember('booking', ops.fn_create_booking(tests.id('enquiry'), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
update ops.bookings set status = 'confirmed', scheduled_start_at = now() - interval '2 days',
  scheduled_end_at = now() - interval '2 days' + interval '3 hours' where id = tests.id('booking');
select tests.remember('assignment', ops.fn_assign_staff(tests.id('booking'), tests.id('staff'),
  now() - interval '2 days', now() - interval '2 days' + interval '3 hours',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'));
select tests.reset_role();

select tests.act_as_anon();
select throws_ok('select * from ops.job_completions', '42501', null, 'denied: anon cannot read completion evidence');
select throws_ok('select * from ops.reviews', '42501', null, 'denied: anon cannot read reviews');
select throws_ok('select * from ops.booking_change_requests', '42501', null, 'denied: anon cannot read change requests');
select tests.reset_role();

select tests.act_as(tests.id('stranger'));
select throws_ok(format('select ops.fn_complete_job(%L, null, false, null)', tests.id('booking')),
  '42501', 'FORBIDDEN', 'denied: unassigned staff cannot complete another job');
select tests.reset_role();

select tests.act_as(tests.id('staff'));
select lives_ok(format('select ops.fn_start_job(%L)', tests.id('booking')), 'assigned staff starts the job');
select throws_ok(format('select ops.fn_complete_job(%L, null, false, null)', tests.id('booking')),
  'P0001', 'VALIDATION_FAILED', 'completion needs photo evidence');
select tests.reset_role();

select tests.act_as(tests.id('manager'));
select lives_ok(format('select ops.fn_complete_job(%L, null, true, %L)', tests.id('booking'), 'Camera broken'),
  'manager can waive photo with a reason');
select tests.reset_role();
select tests.act_as(tests.id('stranger'));
select is((select count(*)::int from ops.job_completions), 0, 'denied: unrelated staff cannot read completion record');
select tests.reset_role();
select * from finish();
rollback;
