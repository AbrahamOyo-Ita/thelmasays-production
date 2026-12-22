begin;
select plan(13);

select tests.remember('owner', tests.create_user('o20@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('em', tests.create_user('em20@example.test', 'Events Manager'));
select tests.grant_role(tests.id('em'), 'events_manager', 'conference');
select tests.remember('cc', tests.create_user('cc20@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');
select set_config('tests.from', (now() - interval '1 day')::text, true);
select set_config('tests.to', (now() + interval '1 day')::text, true);

-- A paid ticket order on the conference: ₦25,000 collected, 1 booking, 1 ticket sold.
select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('ev', evt.fn_save_event(null, tests.unit('conference'), 'rep-20', 'Report Day', '', '', '', '', now() + interval '9 days', now() + interval '9 days 4 hours', null, null, 50, ''));
select tests.remember('tt', evt.fn_save_ticket_type(null, tests.id('ev'), 'Standard', '', 2500000, 50, 4, null, null, 'public', null, 0, true));
select evt.fn_event_transition(tests.id('ev'), 'published');
select tests.reset_role();
select tests.act_as_service();
select tests.remember('o', (select order_id from evt.fn_reserve_tickets(tests.id('ev'), 'Ada', 'ada20@example.test', null,
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Ada"}]}]', tests.id('tt'))::jsonb, null, null, gen_random_uuid())));
select fin.fn_submit_bank_transfer((select invoice_id from evt.orders where id = tests.id('o')),
  'receipts/' || (select invoice_id from evt.orders where id = tests.id('o')) || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, 2500000, current_date, null, gen_random_uuid());
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_approve_bank_transfer((select id from fin.bank_transfers where invoice_id = (select invoice_id from evt.orders where id = tests.id('o'))), 2500000, current_date);
select tests.reset_role();

select is((select count(*)::int from rpt.metric_definitions), 9, 'nine metrics defined in one place');

-- The owner sees money and counts.
select tests.act_as(tests.id('owner'), 'aal2');
select ok(rpt.fn_metric('net_collections', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz) >= 2500000, 'net collections include the payment');
select is(rpt.fn_metric('net_collections', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz, tests.unit('conference')), 2500000::numeric, 'unit filter: conference only');
select is(rpt.fn_metric('net_collections', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz, tests.unit('crystal-clean')), 0::numeric, 'unit filter: nothing for Crystal Clean');
select is(rpt.fn_metric('tickets_sold', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz, tests.unit('conference')), 1::numeric, 'tickets sold');
select is(rpt.fn_metric('confirmed_bookings', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz, tests.unit('conference')), 1::numeric, 'confirmed bookings by confirmation date');
select ok((select value from rpt.fn_metric_by_unit('net_collections', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz) where unit_name = 'HerHaven Conference') = 2500000, 'split by business');
select is((select count(*)::int from rpt.fn_metric_monthly('net_collections', 12)), 12, 'twelve monthly points');
select throws_ok('select rpt.fn_metric(''net_collections'', now(), now() - interval ''1 day'')', 'P0001', 'VALIDATION_FAILED', 'period must run forwards');
select tests.reset_role();

-- No finance access: no money figure at all (null, not zero). Other businesses see nothing of the conference.
select tests.act_as(tests.id('em'), 'aal1');
select is(rpt.fn_metric('net_collections', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz), null, 'denied: no finance access gets no figure');
select is(rpt.fn_metric('tickets_sold', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz), 1::numeric, 'events manager sees tickets');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select is(rpt.fn_metric('tickets_sold', current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz), null, 'denied: another business gets no ticket figure');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select rpt.fn_metric(''net_collections'', now() - interval ''1 day'', now())', '42501', null, 'denied: anon');
select tests.reset_role();

select * from finish();
rollback;
