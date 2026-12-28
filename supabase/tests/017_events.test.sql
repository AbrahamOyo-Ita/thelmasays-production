begin;
select plan(44);

select tests.remember('owner', tests.create_user('o17@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('em', tests.create_user('em17@example.test', 'Events Manager'));
select tests.grant_role(tests.id('em'), 'events_manager', 'conference');
select tests.remember('door', tests.create_user('door17@example.test', 'Door Staff'));
select tests.grant_role(tests.id('door'), 'checkin_staff', 'conference');
select tests.remember('cc', tests.create_user('cc17@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

-- Setup: an event with 2 public tickets and a code-only VIP type.
select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('ev', evt.fn_save_event(null, tests.unit('conference'), 'summit-17', 'HerHaven Summit', 'Rise', 'A day of talks.', 'Hall A',
  'Calabar', now() + interval '30 days', now() + interval '30 days 8 hours', null, null, 4, 'No refunds within 7 days.'));
select throws_ok(format('select evt.fn_event_transition(%L, ''published'')', tests.id('ev')), 'P0001', 'VALIDATION_FAILED', 'no publishing without a ticket type');
select tests.remember('std', evt.fn_save_ticket_type(null, tests.id('ev'), 'Standard', '', 2500000, 2, 4, null, null, 'public', null, 0, true));
select throws_ok(format('select evt.fn_save_ticket_type(null, %L, ''VIP'', '''', 10000000, 5, 2, null, null, ''code'', null, 1, true)', tests.id('ev')),
  'P0001', 'VALIDATION_FAILED', 'code-only tickets need a code');
select tests.remember('vip', evt.fn_save_ticket_type(null, tests.id('ev'), 'VIP', '', 10000000, 5, 2, null, null, 'code', 'Inner-Circle', 1, true));
select lives_ok(format('select evt.fn_save_promo_code(%L, ''friends'', ''percent'', 10, 1, null, null)', tests.id('ev')), 'promo code saved');
select lives_ok(format('select evt.fn_event_transition(%L, ''published'')', tests.id('ev')), 'manager publishes');
select tests.reset_role();

-- Denied: another business, the door team and anonymous visitors.
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select evt.fn_event_transition(%L, ''draft'')', tests.id('ev')), '42501', 'FORBIDDEN', 'denied: another business cannot change the event');
select is((select count(*)::int from evt.events), 0, 'denied: another business sees no events');
select tests.reset_role();
select tests.act_as(tests.id('door'), 'aal1');
select throws_ok(format('select evt.fn_save_ticket_type(null, %L, ''Late'', '''', 100, 1, 1, null, null, ''public'', null, 0, true)', tests.id('ev')),
  '42501', 'FORBIDDEN', 'denied: door staff cannot add tickets');
select tests.reset_role();
select tests.act_as_anon();
select is((select jsonb_array_length(evt.fn_public_event('summit-17') -> 'ticket_types')), 1, 'public sees only public ticket types');
select is((select jsonb_array_length(evt.fn_public_event('summit-17', 'inner-circle') -> 'ticket_types')), 2, 'the code unlocks VIP, any case');
select throws_ok('select * from evt.orders', '42501', null, 'denied: anon cannot read orders');
select throws_ok(format('select evt.fn_reserve_tickets(%L, ''A'', ''a@b.c'', null, ''[]'', null, null, gen_random_uuid())', tests.id('ev')),
  '42501', null, 'denied: anon cannot reserve directly');
select tests.reset_role();

-- Checkout (the API runs as a system step; prices come from the database).
select tests.act_as_service();
select tests.remember('o1', (select order_id from evt.fn_reserve_tickets(tests.id('ev'), 'Ada Obi', 'ada17@example.test', null,
  format('[{"ticket_type_id":"%s","price_kobo":1,"attendees":[{"name":"Ada Obi"},{"name":"Bisi Ade","email":"bisi17@example.test"}]}]', tests.id('std'))::jsonb,
  null, null, '00000000-0000-4000-8000-000000017001')));
select is((select total_kobo from evt.orders where id = tests.id('o1')), 5000000::bigint, 'client price ignored: 2 x 25,000');
select is((select created from evt.fn_reserve_tickets(tests.id('ev'), 'Ada Obi', 'ada17@example.test', null, '[]', null, null, '00000000-0000-4000-8000-000000017001')),
  false, 'same Idempotency-Key returns the same order');
select ok((select reference from evt.orders where id = tests.id('o1')) ~ '^TK-[2-9A-Z]{5}$', 'TK- reference');
select is((select count(*)::int from evt.tickets where order_id = tests.id('o1') and status = 'reserved'), 2, 'two reserved tickets');
select is((select i.amount_kobo from fin.invoices i join evt.orders o on o.invoice_id = i.id where o.id = tests.id('o1')), 5000000::bigint, 'invoice matches the order');
select throws_ok(format('select evt.fn_reserve_tickets(%L, ''Cy'', ''cy17@example.test'', null, %L, null, null, gen_random_uuid())', tests.id('ev'),
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Cy"}]}]', tests.id('std'))), 'P0001', 'INVENTORY_EXHAUSTED', 'held stock is not sold twice');
select throws_ok(format('select evt.fn_reserve_tickets(%L, ''Cy'', ''cy17@example.test'', null, %L, null, null, gen_random_uuid())', tests.id('ev'),
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Cy"}]}]', tests.id('vip'))), 'P0002', 'NOT_FOUND', 'VIP needs its code');
select throws_ok(format('select evt.fn_reserve_tickets(%L, ''Cy'', ''cy17@example.test'', null, %L, ''Inner-Circle'', null, gen_random_uuid())', tests.id('ev'),
  format('[{"ticket_type_id":"%s","attendees":[{"name":"A"},{"name":"B"},{"name":"C"}]}]', tests.id('vip'))), 'P0001', 'VALIDATION_FAILED', 'per-order limit');
select tests.remember('o2', (select order_id from evt.fn_reserve_tickets(tests.id('ev'), 'Cy Eze', 'cy17@example.test', null,
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Cy Eze"},{"name":"Dayo"}]}]', tests.id('vip'))::jsonb, 'inner-circle', 'FRIENDS', gen_random_uuid())));
select is((select discount_kobo::text || '/' || total_kobo::text from evt.orders where id = tests.id('o2')), '2000000/18000000', '10% promo off 200,000');
select throws_ok(format('select evt.fn_reserve_tickets(%L, ''Ed'', ''ed17@example.test'', null, %L, ''inner-circle'', null, gen_random_uuid())', tests.id('ev'),
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Ed"}]}]', tests.id('vip'))), 'P0001', 'INVENTORY_EXHAUSTED', 'event capacity (4) is a hard cap across types');
select throws_ok(format('select evt.fn_reserve_tickets(%L, ''Ed'', ''ed17@example.test'', null, ''[]'', null, ''FRIENDS'', gen_random_uuid())', tests.id('ev')),
  'P0001', 'VALIDATION_FAILED', 'empty order refused');

-- Bank receipt keeps the hold; approval confirms and validates tickets.
select fin.fn_submit_bank_transfer((select invoice_id from evt.orders where id = tests.id('o1')),
  'receipts/' || (select invoice_id from evt.orders where id = tests.id('o1')) || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, 5000000, current_date, null, gen_random_uuid());
select is((select status::text from evt.orders where id = tests.id('o1')), 'awaiting_review', 'receipt keeps the hold');
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_approve_bank_transfer((select id from fin.bank_transfers where invoice_id = (select invoice_id from evt.orders where id = tests.id('o1'))), 5000000, current_date);
select tests.reset_role();
select is((select status::text from evt.orders where id = tests.id('o1')), 'confirmed', 'full payment confirms the order');
select is((select count(*)::int from evt.tickets where order_id = tests.id('o1') and status = 'valid'), 2, 'tickets become valid');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('o1') and type = 'events.order.confirmed'), 1, 'confirmed event');
select ok((select payload ? 'customer_id' and not payload ? 'email' from core.domain_events where aggregate_id = tests.id('o1') and type = 'events.order.confirmed'), 'event carries ids, no email');

-- The hold runs out: stock returns.
update evt.orders set expires_at = now() - interval '1 minute' where id = tests.id('o2');
select tests.act_as_service();
select is(evt.fn_sweep_orders(), 1, 'sweep expires the hold');
select is((select count(*)::int from evt.tickets where order_id = tests.id('o2') and status = 'cancelled'), 2, 'held tickets cancelled');
select is((evt.fn_public_event('summit-17') ->> 'event_left')::int, 2, 'expired stock goes back on sale');

-- Free events skip payment.
select tests.reset_role();
select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('fe', evt.fn_save_event(null, tests.unit('conference'), 'meetup-17', 'Open Meetup', '', '', 'Hall B', '', now() + interval '10 days', now() + interval '10 days 2 hours', null, null, 50, ''));
select tests.remember('ft', evt.fn_save_ticket_type(null, tests.id('fe'), 'Free entry', '', 0, 50, 2, null, null, 'public', null, 0, true));
select evt.fn_event_transition(tests.id('fe'), 'published');
select tests.reset_role();
select tests.act_as_service();
select tests.remember('o3', (select order_id from evt.fn_reserve_tickets(tests.id('fe'), 'Funmi', 'funmi17@example.test', null,
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Funmi Bello"}]}]', tests.id('ft'))::jsonb, null, null, gen_random_uuid())));
select is((select status::text || '/' || coalesce(invoice_id::text, 'none') from evt.orders where id = tests.id('o3')), 'confirmed/none', 'free order confirms with no invoice');

-- Issuing: only hashes are kept.
select is((select count(*)::int from evt.fn_tickets_to_send()), 3, 'three valid tickets wait to be sent');
select evt.fn_set_ticket_token(ticket_id, sha256(convert_to('token-' || ticket_id::text, 'UTF8'))) from evt.fn_tickets_to_send();
select is((select count(*)::int from evt.fn_tickets_to_send()), 0, 'all sent');
select tests.reset_role();
select set_config('tests.free', 'token-' || (select min(id::text) from evt.tickets where order_id = tests.id('o3')), true);
select tests.act_as_anon();
select is((select evt.fn_ticket_by_token(sha256(convert_to(current_setting('tests.free'), 'UTF8'))) ->> 'attendee'),
  'Funmi Bello', 'the ticket page reads by token hash');
select tests.reset_role();

-- Check-in at the door: once, atomically.
-- Ada's ticket by name: the order holds two, and picking by random uuid made this test flaky.
select set_config('tests.tok', 'token-' || (select t.id::text from evt.tickets t join evt.event_attendees a on a.id = t.attendee_id
  where t.order_id = tests.id('o1') and a.full_name like 'Ada%'), true);
select tests.act_as(tests.id('door'), 'aal1');
select is((select result || '/' || first_name from evt.fn_check_in(tests.id('ev'), sha256(convert_to(current_setting('tests.tok'), 'UTF8')))), 'admitted/Ada', 'first scan admits, first name only');
select is((select result from evt.fn_check_in(tests.id('ev'), sha256(convert_to(current_setting('tests.tok'), 'UTF8')))), 'already_used', 'second scan is already used');
select is((select result from evt.fn_check_in(tests.id('ev'), sha256(convert_to('made-up', 'UTF8')))), 'not_valid', 'unknown code is not valid');
select is((select result from evt.fn_check_in(tests.id('fe'), sha256(convert_to(current_setting('tests.tok'), 'UTF8')))), 'not_valid', 'a ticket only works at its own event');
select is((evt.fn_checkin_stats(tests.id('ev')) ->> 'admitted')::int, 1, 'live count');
select is((select count(*)::int from evt.fn_checkin_search(tests.id('ev'), 'bisi')), 1, 'manual lookup by name');
select is((select count(*)::int from evt.orders), 0, 'door staff do not see orders or emails');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select * from evt.fn_check_in(%L, null, %L)', tests.id('ev'), (select max(id::text) from evt.tickets where order_id = tests.id('o1'))), '42501', 'FORBIDDEN', 'denied: another business cannot check in');
select tests.reset_role();

-- Portal: the buyer sees their order; a stranger sees nothing.
select tests.remember('ada', tests.create_user('ada17@example.test', 'Ada Obi'));
select tests.act_as(tests.id('ada'));
select is((select jsonb_array_length(crm.fn_my_orders())), 1, 'buyer sees the order in their account');
select tests.reset_role();
select tests.remember('stranger', tests.create_user('stranger17@example.test', 'Stranger'));
select tests.act_as(tests.id('stranger'));
select throws_ok(format('select evt.fn_my_order_tickets(%L)', tests.id('o1')), 'P0002', 'NOT_FOUND', 'denied: another account cannot resend tickets');
select tests.reset_role();

select * from finish();
rollback;
