begin;
select plan(17);

select tests.remember('em', tests.create_user('em27@example.test', 'Events Manager'));
select tests.grant_role(tests.id('em'), 'events_manager', 'conference');
select tests.remember('cc', tests.create_user('cc27@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

-- Ticket styles (D-077)
select is((select ticket_style from evt.events where slug = 'vision-board-picnic'), 'blush', 'the picnic uses the blush tickets');
select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('ev', evt.fn_save_event(null, tests.unit('conference'), 'gala-27', 'HerHaven Gala', 'Own your story', 'An evening.', 'Hall B',
  'Calabar', now() + interval '20 days', now() + interval '20 days 5 hours', null, null, 10, ''));
select is((select ticket_style from evt.events where id = tests.id('ev')), 'signature', 'a new event starts with the signature tickets');
select lives_ok(format('select evt.fn_set_ticket_style(%L, ''midnight'')', tests.id('ev')), 'allowed: the events manager picks a style');
select is((select ticket_style from evt.events where id = tests.id('ev')), 'midnight', 'the style is saved');
select throws_ok(format('select evt.fn_set_ticket_style(%L, ''neon'')', tests.id('ev')), 'P0001', 'VALIDATION_FAILED', 'only the four styles are accepted');
select tests.reset_role();
select ok(exists (select 1 from audit.log where target_id = tests.id('ev') and metadata ->> 'ticket_style' = 'midnight'), 'the change is audited');

select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select evt.fn_set_ticket_style(%L, ''blush'')', tests.id('ev')), '42501', 'FORBIDDEN', 'denied: another business cannot restyle the event');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok(format('select evt.fn_set_ticket_style(%L, ''blush'')', tests.id('ev')), '42501', null, 'denied: visitors cannot restyle an event');
select tests.reset_role();

-- Customer email log: the service role claims once; nobody else can read or write it.
select tests.act_as_service();
select ok(ntf.fn_claim_customer_email('event:test-1', 'quote_sent', null, 'quote', gen_random_uuid()) is not null, 'the first claim wins');
select ok(ntf.fn_claim_customer_email('event:test-1', 'quote_sent', null, 'quote', gen_random_uuid()) is null, 'a second claim of the same email gets nothing');
select lives_ok($$select ntf.fn_finish_customer_email((select id from ntf.customer_emails where dedupe_key = 'event:test-1'), 'failed', 'SERVICE_UNAVAILABLE')$$, 'a failed send is recorded');
select ok(ntf.fn_claim_customer_email('event:test-1', 'quote_sent', null, 'quote', gen_random_uuid()) is null, 'a failed email waits 10 minutes before a retry');
update ntf.customer_emails set attempted_at = now() - interval '11 minutes' where dedupe_key = 'event:test-1';
select ok(ntf.fn_claim_customer_email('event:test-1', 'quote_sent', null, 'quote', gen_random_uuid()) is not null, 'then it is retried');
select ntf.fn_finish_customer_email((select id from ntf.customer_emails where dedupe_key = 'event:test-1'), 'sent', null, 're_msg_123');
select is((select provider_id || ':' || status from ntf.customer_emails where dedupe_key = 'event:test-1'), 're_msg_123:sent', 'a sent email keeps the provider ID');
select tests.reset_role();

select tests.act_as(tests.id('em'), 'aal1');
select throws_ok('select count(*) from ntf.customer_emails', '42501', null, 'denied: staff cannot read the email log');
select throws_ok($$select ntf.fn_claim_customer_email('event:x', 'quote_sent', null, 'quote', gen_random_uuid())$$, '42501', null, 'denied: staff cannot claim an email');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select count(*) from ntf.customer_emails', '42501', null, 'denied: visitors cannot read the email log');
select tests.reset_role();

select * from finish();
rollback;
