begin;
select plan(3);
create function tests.booking_reference(p_id uuid) returns text language sql security definer set search_path = '' as
  $$ select reference from ops.bookings where id = p_id $$;
grant execute on function tests.booking_reference(uuid) to anon;
select tests.act_as_service();
select tests.remember('enquiry_a', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form',
  'Guest A', 'change-a@example.test', null)));
select tests.remember('enquiry_b', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form',
  'Guest B', 'change-b@example.test', null)));
select core.fn_issue_guest_token('enquiry', tests.id('enquiry_a'), decode(repeat('ab', 32), 'hex'));
select core.fn_issue_guest_token('enquiry', tests.id('enquiry_b'), decode(repeat('cd', 32), 'hex'));
select tests.remember('booking_a', ops.fn_create_booking(tests.id('enquiry_a'), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
select tests.remember('booking_b', ops.fn_create_booking(tests.id('enquiry_b'), 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'));
update ops.bookings set status = 'awaiting_payment' where id in (tests.id('booking_a'), tests.id('booking_b'));
select tests.reset_role();

select tests.act_as_anon();
select tests.remember('change', core.fn_request_booking_change(
  tests.booking_reference(tests.id('booking_a')), decode(repeat('ab', 32), 'hex'),
  'cancel', 'Please cancel my clean', null, null, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'));
select is(core.fn_request_booking_change(
  tests.booking_reference(tests.id('booking_a')), decode(repeat('ab', 32), 'hex'),
  'cancel', 'Please cancel my clean', null, null, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'), tests.id('change'),
  'same guest request key replays to the same change');
select throws_ok(format('select core.fn_request_booking_change(%L, decode(repeat(''ab'', 32), ''hex''), ''cancel'', %L, null, null, %L)',
  tests.booking_reference(tests.id('booking_a')), 'A different reason', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  'P0001', 'IDEMPOTENCY_CONFLICT', 'changed request body cannot reuse a key');
select throws_ok(format('select core.fn_request_booking_change(%L, decode(repeat(''cd'', 32), ''hex''), ''cancel'', %L, null, null, %L)',
  tests.booking_reference(tests.id('booking_b')), 'Please cancel my clean', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  'P0001', 'IDEMPOTENCY_CONFLICT', 'another booking cannot reuse a request key');
select tests.reset_role();
select * from finish();
rollback;
