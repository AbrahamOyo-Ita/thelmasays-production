begin;
select plan(50);

-- People: the owner (every business), finance for Crystal Clean, finance for Coaching, a Crystal Clean manager.
select tests.remember('owner', tests.create_user('o11@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('fin', tests.create_user('f11@example.test', 'Finance'));
select tests.grant_role(tests.id('fin'), 'finance_officer', 'crystal-clean');
select tests.remember('fin_co', tests.create_user('fc11@example.test', 'Finance Coaching'));
select tests.grant_role(tests.id('fin_co'), 'finance_officer', 'coaching');
select tests.remember('mgr', tests.create_user('m11@example.test', 'Manager'));
select tests.grant_role(tests.id('mgr'), 'unit_manager', 'crystal-clean');
select tests.remember('cust_user', tests.create_user('c11@example.test', 'Customer'));

-- Devices, and no quiet hours so results do not depend on the clock.
select tests.act_as(tests.id('owner'), 'aal2');
select tests.remember('owner_sub', ntf.fn_save_push_subscription('https://push.example.test/owner', repeat('p', 87), repeat('a', 22), 'Owner phone'));
select ntf.fn_save_preferences('00:00', '00:00', false, true);
select tests.reset_role();
select tests.act_as(tests.id('fin'), 'aal2');
select tests.remember('fin_sub', ntf.fn_save_push_subscription('https://push.example.test/fin', repeat('p', 87), repeat('a', 22), null));
select ntf.fn_save_preferences('00:00', '00:00', false, true);
select tests.reset_role();
select tests.act_as(tests.id('mgr'), 'aal1');
select tests.remember('mgr_sub', ntf.fn_save_push_subscription('https://push.example.test/mgr', repeat('p', 87), repeat('a', 22), null));
select ntf.fn_save_preferences('00:00', '00:00', false, true);
select tests.reset_role();

-- A guest enquiry is routed to people who can read Crystal Clean enquiries.
select tests.act_as_service();
select tests.remember('enq', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Private Person', 'p11@example.test', null)));
select tests.remember('enq_event', (select id from core.domain_events where aggregate_id = tests.id('enq') and type = 'enquiry.created'));
select ok(ntf.fn_route_event(tests.id('enq_event')) >= 1, 'enquiry.created reaches at least one person');
select is(ntf.fn_route_event(tests.id('enq_event')), 0, 'routing the same event again adds nothing');
select tests.reset_role();

select is((select count(*)::int from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner')), 1, 'owner gets exactly one');
select is((select count(*)::int from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('fin_co')), 0, 'another business does not');
select is((select title from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner')), 'New enquiry. Crystal Clean.', 'title names the business only');
select ok((select body || title not like '%Private%' and body like 'Tap to review CC-%' from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner')), 'no customer name, reference included');
select is((select deep_link from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner')), '/admin/enquiries/' || tests.id('enq'), 'deep link to the enquiry');
select is((select push from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner')), 'send', 'High pushes by default');
select is((select count(*)::int from ntf.deliveries d join ntf.notifications n on n.id = d.notification_id
  where n.event_id = tests.id('enq_event') and n.recipient_id = tests.id('owner') and d.status = 'queued'), 1, 'one queued push for the owner''s device');

-- Nobody is alerted about their own action.
insert into core.domain_events (type, business_unit_id, aggregate_type, aggregate_id, actor_type, actor_id, payload)
values ('payment.exception', tests.unit('crystal-clean'), 'payment_intent', gen_random_uuid(), 'user', tests.id('owner'), '{"reference":"PAY-7K3Q9X2M"}')
returning tests.remember('own_event', id);
select ntf.fn_route_event(tests.id('own_event'));
select is((select count(*)::int from ntf.notifications where event_id = tests.id('own_event') and recipient_id = tests.id('owner')), 0, 'the actor is not alerted');
select is((select count(*)::int from ntf.notifications where event_id = tests.id('own_event') and recipient_id = tests.id('fin')), 1, 'others with access are');

-- Push plan: quiet hours and preferences (NTF-001, NTF-005, NTF-010). 23:00 and 12:00 Lagos.
select tests.act_as(tests.id('fin_co'), 'aal2');
select ntf.fn_save_preferences('22:00', '07:00', false, true);
select tests.reset_role();
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'normal', '2026-12-18 23:00+01'), 'none', 'Normal is inbox only by default');
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'low', '2026-12-18 12:00+01'), 'none', 'Low never pushes');
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'high', '2026-12-18 23:00+01'), 'send', 'High delivers in quiet hours by default');
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'critical', '2026-12-18 23:00+01'), 'send', 'Critical always delivers');
select tests.act_as(tests.id('fin_co'), 'aal2');
select ntf.fn_set_push_preference(null, 'payment', true);
select ntf.fn_save_preferences('22:00', '07:00', true, true);
select tests.reset_role();
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'normal', '2026-12-18 23:00+01'), 'held', 'Normal with push on is held in quiet hours');
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'normal', '2026-12-18 12:00+01'), 'send', 'and sends in the day');
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'high', '2026-12-18 06:59+01'), 'held', 'High held when opted into quiet hours');
select is(ntf.fn_push_plan(tests.id('fin_co'), null, 'payment', 'high', '2026-12-18 07:00+01'), 'send', 'quiet hours end at 7:00');
select tests.act_as(tests.id('fin_co'), 'aal2');
select ntf.fn_set_push_preference(tests.unit('coaching'), null, false);
select tests.reset_role();
select is(ntf.fn_push_plan(tests.id('fin_co'), tests.unit('coaching'), 'payment', 'high', '2026-12-18 12:00+01'), 'none', 'a muted business wins over the category');
select is(ntf.fn_push_plan(tests.id('fin_co'), tests.unit('coaching'), 'payment', 'critical', '2026-12-18 12:00+01'), 'send', 'Critical ignores mutes');

-- Burst control (NTF-011): 5 pushes, then one summary, then quiet.
select tests.act_as_service();
select ntf.fn_route_event(core.fn_emit_event('bank_transfer.submitted', 'bank_transfer', gen_random_uuid(), tests.unit('crystal-clean'),
  jsonb_build_object('reference', 'TRF-AAAAAA' || g))) from generate_series(1, 7) g;
select tests.reset_role();
-- Ordered by the reference (1 to 7): all seven share one transaction's now(), so created_at ties and ids are random.
select is((select string_agg(n.push, ',' order by e.payload ->> 'reference') from ntf.notifications n join core.domain_events e on e.id = n.event_id
  where n.recipient_id = tests.id('fin') and e.type = 'bank_transfer.submitted'), 'send,send,send,send,summary,collapsed,collapsed', 'the earlier payment alert counts: after 5 in 10 minutes, one summary then quiet');

-- RLS: people see only their own (allowed and denied).
select tests.act_as(tests.id('fin'), 'aal2');
select is((select count(*)::int from ntf.notifications where recipient_id <> tests.id('fin')), 0, 'denied: cannot read other people''s alerts');
select ok((select count(*)::int from ntf.notifications) >= 8, 'allowed: reads own alerts');
select is((select count(*)::int from ntf.push_subscriptions where user_id <> tests.id('fin')), 0, 'denied: cannot see other devices');
select throws_ok('select endpoint from ntf.push_subscriptions', '42501', null, 'denied: push endpoint and keys are not readable');
select throws_ok(format('select ntf.fn_route_event(%L)', tests.id('enq_event')), '42501', null, 'denied: people cannot route events');
select throws_ok('select * from ntf.fn_claim_deliveries(1)', '42501', null, 'denied: people cannot claim deliveries');
select throws_ok(format('insert into ntf.notifications (event_id, recipient_id, audience, category, priority, title, deep_link, tag) values (%L, %L, ''staff'', ''x'', ''high'', ''Fake'', ''/admin'', ''x'')',
  tests.id('enq_event'), tests.id('fin')), '42501', null, 'denied: cannot write alerts');
select is(ntf.fn_open((select id from ntf.notifications where recipient_id = tests.id('owner') limit 1)), null, 'denied: opening someone else''s alert does nothing');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from ntf.notifications', '42501', null, 'denied: anon has no inbox');
select tests.reset_role();

-- Opening records read and opened (NTF-009).
select tests.act_as(tests.id('owner'), 'aal2');
select is(ntf.fn_open((select id from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner'))), '/admin/enquiries/' || tests.id('enq'), 'open returns the deep link');
select ok((select opened_at is not null and read_at is not null from ntf.notifications where event_id = tests.id('enq_event') and recipient_id = tests.id('owner')), 'opened and read recorded');
select ok(ntf.fn_mark_read() >= 0, 'mark all read runs');
select is((select count(*)::int from ntf.notifications where read_at is null), 0, 'nothing left unread');
select tests.reset_role();

-- Sender: retries 30 s, 2 min, 10 min, 1 hour, then dead; 404 or 410 revokes the device (NTF-007).
select tests.act_as_service();
select tests.remember('d1', (select delivery_id from ntf.fn_claim_deliveries(100) where endpoint like '%/owner' limit 1));
select is(ntf.fn_delivery_result(tests.id('d1'), 'error', 'timeout'), 'queued', 'first failure retries');
select ok((select next_attempt_at between now() + interval '29 seconds' and now() + interval '31 seconds' from ntf.deliveries where id = tests.id('d1')), 'after 30 seconds');
select tests.reset_role();
update ntf.deliveries set attempts = 5, status = 'sending' where id = tests.id('d1');
select tests.act_as_service();
select is(ntf.fn_delivery_result(tests.id('d1'), 'error', 'timeout'), 'dead', 'fifth failure is dead');
-- The first claim already took every ready delivery; pick the finance device's one.
select tests.remember('d2', (select id from ntf.deliveries where subscription_id = tests.id('fin_sub') and status = 'sending' limit 1));
select is(ntf.fn_delivery_result(tests.id('d2'), 'gone', '410'), 'revoked', 'gone revokes');
select tests.reset_role();
select ok((select revoked_reason = 'gone' from ntf.push_subscriptions where id = tests.id('fin_sub')), 'device marked gone');
select is((select count(*)::int from ntf.deliveries where subscription_id = tests.id('fin_sub') and status in ('queued', 'sending')), 0, 'nothing else queued to a dead device');

-- A staff member who loses access gets nothing (NTF-002), and expired items never send (NTF-008).
delete from core.staff_memberships where user_id = tests.id('mgr');
update ntf.deliveries set status = 'queued', locked_until = null where subscription_id = tests.id('owner_sub') and status = 'sending';
update ntf.notifications set expires_at = now() - interval '1 minute'
where id = (select notification_id from ntf.deliveries where subscription_id = tests.id('owner_sub') and status = 'queued' limit 1)
returning tests.remember('expired_n', id);
select tests.act_as_service();
select is((select count(*)::int from ntf.fn_claim_deliveries(100) where endpoint like '%/mgr'), 0, 'revoked staff are not sent');
select tests.reset_role();
select ok((select bool_and(status = 'revoked') from ntf.deliveries where subscription_id = tests.id('mgr_sub')), 'their deliveries are revoked');
select is((select status from ntf.deliveries where notification_id = tests.id('expired_n')), 'expired', 'expired item never sends');

-- Customers with an account are told when their transfer is approved.
update crm.customers set user_id = tests.id('cust_user') where id = (select customer_id from crm.enquiries where id = tests.id('enq'));
select tests.act_as_service();
select ntf.fn_route_event(core.fn_emit_event('bank_transfer.approved', 'bank_transfer', gen_random_uuid(), tests.unit('crystal-clean'),
  jsonb_build_object('reference', 'TRF-BBBBBBB', 'customer_id', (select customer_id from crm.enquiries where id = tests.id('enq')))));
select tests.reset_role();
select is((select audience || ' ' || deep_link from ntf.notifications where recipient_id = tests.id('cust_user')), 'customer /account/notifications', 'customer alert opens their account');

-- Digest (NTF-006): held items once a day.
update ntf.notifications set push = 'held', read_at = null where recipient_id = tests.id('fin_co') or id = (select id from ntf.notifications where recipient_id = tests.id('fin') limit 1);
select tests.act_as_service();
-- 7:30 AM Lagos today, or now if later: the run that would pick these up.
select ok(exists (select 1 from ntf.fn_digest_candidates(greatest(now(), ((now() at time zone 'Africa/Lagos')::date + time '07:30') at time zone 'Africa/Lagos')) where user_id = tests.id('fin')), 'digest due at 7:30');
select ok((select count(*) from ntf.fn_take_digest(tests.id('fin'))) >= 1, 'digest lists held items');
select is((select count(*)::int from ntf.fn_take_digest(tests.id('fin'))), 0, 'only once a day');
select tests.reset_role();

-- Rules are data, and cannot carry amounts or unknown placeholders (NTF-003).
select throws_ok($$insert into ntf.rules (event_type, category, priority, audience, permission_key, title, deep_link)
  values ('x.y', 'payment', 'high', 'permission', 'finance.read', 'Paid ₦5,000', '/admin')$$, '23514', null, 'no amounts in push text');
select throws_ok($$insert into ntf.rules (event_type, category, priority, audience, permission_key, title, deep_link)
  values ('x.y', 'payment', 'high', 'permission', 'finance.read', 'Hello {name}', '/admin')$$, '23514', null, 'no unknown placeholders');

select * from finish();
rollback;
