begin;
select plan(13);

select tests.remember('manager', tests.create_user('phase-manager@example.test', 'CC Manager'));
select tests.remember('other_manager', tests.create_user('phase-other@example.test', 'Other Manager'));
select tests.remember('field_a', tests.create_user('phase-a@example.test', 'Ada Staff'));
select tests.remember('field_b', tests.create_user('phase-b@example.test', 'Bisi Staff'));
select tests.grant_role(tests.id('manager'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('other_manager'), 'unit_manager', 'coaching');
select tests.grant_role(tests.id('field_a'), 'field_staff', 'crystal-clean');
select tests.grant_role(tests.id('field_b'), 'field_staff', 'crystal-clean');

select tests.act_as_service();
select tests.remember('enquiry_a', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Customer Ada',
  'phase-customer-a@example.test', '+2348031234567', '{"address":"12 Example Road","landmark":"Market","accessNotes":"Use side gate"}'::jsonb)));
select tests.remember('enquiry_b', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Customer Bisi',
  'phase-customer-b@example.test', '+2348031234568', '{"address":"18 Another Road"}'::jsonb)));
select tests.remember('booking_a', ops.fn_create_booking(tests.id('enquiry_a'), '11111111-1111-4111-8111-111111111111'));
select tests.remember('booking_b', ops.fn_create_booking(tests.id('enquiry_b'), '22222222-2222-4222-8222-222222222222'));
select tests.reset_role();

select tests.act_as_anon();
select throws_ok('select * from ops.bookings', '42501', null, 'denied: anon cannot read bookings');
select throws_ok('select * from ops.booking_assignments', '42501', null, 'denied: anon cannot read assignments');
select throws_ok('select * from ops.quotes', '42501', null, 'denied: anon cannot read quotes');
select tests.reset_role();

select tests.act_as(tests.id('other_manager'));
select is((select count(*)::int from ops.bookings), 0, 'denied: other-unit manager cannot read Crystal Clean bookings');
select throws_ok(format('select ops.fn_booking_transition(%L, %L, null)', tests.id('booking_a'), 'under_review'),
  '42501', 'FORBIDDEN', 'denied: other-unit manager cannot move booking');
select tests.reset_role();

select tests.act_as(tests.id('manager'));
select is((select count(*)::int from ops.bookings), 2, 'allowed: unit manager reads unit bookings');
select throws_ok(format('update ops.bookings set status = %L where id = %L', 'confirmed', tests.id('booking_a')),
  '42501', null, 'denied: status cannot be changed directly');
select tests.reset_role();

select tests.act_as_service();
update ops.bookings set status = 'confirmed', scheduled_start_at = '2027-01-20 09:00+01', scheduled_end_at = '2027-01-20 12:00+01'
  where id = tests.id('booking_a');
update ops.bookings set status = 'confirmed', scheduled_start_at = '2027-01-20 10:00+01', scheduled_end_at = '2027-01-20 13:00+01'
  where id = tests.id('booking_b');
select tests.remember('assignment_a', ops.fn_assign_staff(tests.id('booking_a'), tests.id('field_a'),
  '2027-01-20 09:00+01', '2027-01-20 12:00+01', '33333333-3333-4333-8333-333333333333'));
select throws_ok(format('select ops.fn_assign_staff(%L, %L, %L, %L, %L)', tests.id('booking_b'), tests.id('field_a'),
  '2027-01-20 10:00+01', '2027-01-20 13:00+01', '44444444-4444-4444-8444-444444444444'),
  '23P01', null, 'denied: exclusion constraint blocks staff overlap');
select tests.reset_role();

select tests.act_as(tests.id('field_a'));
select is((select count(*)::int from ops.fn_my_jobs()), 1, 'assigned staff sees one job');
select is((select customer_first_name from ops.fn_my_jobs() limit 1), 'Customer', 'assigned staff sees first name only');
select is((select count(*)::int from ops.bookings), 0, 'field staff cannot read full booking rows');
select tests.reset_role();

select tests.act_as(tests.id('field_b'));
select is((select count(*)::int from ops.fn_my_jobs()), 0, 'denied: unassigned field staff sees no jobs');
select tests.reset_role();

select tests.act_as_anon();
select throws_ok('select * from ops.fn_my_jobs()', '42501', null, 'denied: anon cannot list jobs');
select tests.reset_role();

select * from finish();
rollback;
