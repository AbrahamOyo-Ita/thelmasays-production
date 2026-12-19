begin;
select plan(12);

select tests.remember('em', tests.create_user('em19@example.test', 'Events Manager'));
select tests.grant_role(tests.id('em'), 'events_manager', 'conference');
select tests.remember('d1', tests.create_user('d1-19@example.test', 'Door One'));
select tests.grant_role(tests.id('d1'), 'checkin_staff', 'conference');
select tests.remember('d2', tests.create_user('d2-19@example.test', 'Door Two'));
select tests.grant_role(tests.id('d2'), 'checkin_staff', 'conference');
select tests.remember('cc', tests.create_user('cc19@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('ev', evt.fn_save_event(null, tests.unit('conference'), 'meet-19', 'Meetup', '', '', '', '', now() + interval '5 days', now() + interval '5 days 4 hours', null, null, 50, ''));
select tests.remember('tt', evt.fn_save_ticket_type(null, tests.id('ev'), 'Free entry', '', 0, 50, 4, null, null, 'public', null, 0, true));
select evt.fn_event_transition(tests.id('ev'), 'published');
select tests.reset_role();
select tests.act_as_service();
select evt.fn_reserve_tickets(tests.id('ev'), 'Ada Obi', 'ada19@example.test', null,
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Ada Obi"},{"name":"Bisi Ade"}]}]', tests.id('tt'))::jsonb, null, null, gen_random_uuid());
select evt.fn_set_ticket_token(ticket_id, sha256(convert_to('tok-' || ticket_id::text, 'UTF8'))) from evt.fn_tickets_to_send();
select tests.reset_role();
select set_config('tests.t1', (select min(id::text) from evt.tickets where event_id = tests.id('ev')), true);
select set_config('tests.t2', (select max(id::text) from evt.tickets where event_id = tests.id('ev')), true);

-- The manifest: hashes and first names only, and only for door staff of this business.
select tests.act_as(tests.id('d1'), 'aal1');
select is((select count(*)::int from evt.fn_checkin_manifest(tests.id('ev'))), 2, 'door phone gets the list');
select ok((select bool_and(token_hash ~ '^[0-9a-f]{64}$' and first_name in ('Ada', 'Bisi')) from evt.fn_checkin_manifest(tests.id('ev'))), 'hashes and first names only');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select * from evt.fn_checkin_manifest(%L)', tests.id('ev')), '42501', 'FORBIDDEN', 'denied: another business gets no list');
select throws_ok(format('select * from evt.fn_check_in_offline(%L, %L, now(), ''x'')', tests.id('ev'), current_setting('tests.t1')), '42501', 'FORBIDDEN', 'denied: another business cannot sync');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok(format('select * from evt.fn_checkin_manifest(%L)', tests.id('ev')), '42501', null, 'denied: anon gets no list');
select tests.reset_role();

-- Two phones offline admit the same person; the first to sync wins and the clash is audited.
select tests.act_as(tests.id('d1'), 'aal1');
select is((select result from evt.fn_check_in_offline(tests.id('ev'), current_setting('tests.t1')::uuid, now() - interval '3 minutes', 'phone-1')), 'admitted', 'offline admission syncs');
select tests.reset_role();
select ok((select abs(extract(epoch from used_at - (now() - interval '3 minutes'))) < 2 from evt.tickets where id = current_setting('tests.t1')::uuid), 'scan time is kept');
select tests.act_as(tests.id('d2'), 'aal1');
select is((select result from evt.fn_check_in_offline(tests.id('ev'), current_setting('tests.t1')::uuid, now() - interval '2 minutes', 'phone-2')), 'already_used', 'second phone told already used');
select tests.reset_role();
select is((select count(*)::int from audit.log where action = 'ticket.double_admission' and target_id = current_setting('tests.t1')::uuid), 1, 'clash audited');

-- Times are clamped; changes since a moment come back as a delta.
select tests.act_as(tests.id('d2'), 'aal1');
select is((select result from evt.fn_check_in_offline(tests.id('ev'), current_setting('tests.t2')::uuid, now() + interval '2 hours', 'phone-2')), 'admitted', 'future time accepted but clamped');
select is((select count(*)::int from evt.fn_checkin_manifest(tests.id('ev'), now() - interval '10 minutes') where status = 'used'), 2, 'delta brings other phones'' admissions');
select tests.reset_role();
select ok((select used_at <= now() from evt.tickets where id = current_setting('tests.t2')::uuid), 'never in the future');

select * from finish();
rollback;
