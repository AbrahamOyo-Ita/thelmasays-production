begin;
select plan(34);

select tests.remember('cc', tests.create_user('cc28@example.test', 'Ngozi Clean'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');
select tests.remember('co', tests.create_user('co28@example.test', 'Coach Manager'));
select tests.grant_role(tests.id('co'), 'unit_manager', 'coaching');
select tests.remember('gm', tests.create_user('gm28@example.test', 'General Manager'));
select tests.grant_role(tests.id('gm'), 'general_manager');
select tests.remember('fs', tests.create_user('fs28@example.test', 'Field Staff'));
select tests.grant_role(tests.id('fs'), 'field_staff', 'crystal-clean');

select ok(exists (select 1 from core.role_permissions rp join core.roles r on r.id = rp.role_id where r.key = 'owner' and rp.permission_key = 'messages.reply'),
  'the owner can reply to chats');

-- A visitor starts a chat about cleaning (D-078). The server calls the visitor functions with the service role.
select tests.act_as_service();
select tests.remember('c1', (select conversation_id from crm.fn_start_conversation('crystal-clean', 'Ada Okon', 'ada28@example.test', '+2348031234567',
  'Can you clean a 3 bedroom flat on Saturday?', sha256('visitor-token-1'::bytea), '00000000-0000-4000-8000-000000000281')));
select is((select reference from crm.fn_start_conversation('crystal-clean', 'Ada Okon', 'ada28@example.test', null, 'again', sha256('other'::bytea),
  '00000000-0000-4000-8000-000000000281')), crm.fn_guest_thread(sha256('visitor-token-1'::bytea)) ->> 'reference',
  'the same idempotency key returns the same chat');
select ok((crm.fn_guest_thread(sha256('visitor-token-1'::bytea)) ->> 'reference') ~ '^MS-[2-9A-Z]{5}$', 'the visitor opens the chat with their token');
select is(jsonb_array_length(crm.fn_guest_thread(sha256('visitor-token-1'::bytea)) -> 'messages'), 2, 'their message and the automatic welcome');
select ok(crm.fn_guest_thread(sha256('wrong-token'::bytea)) is null, 'denied: a wrong token opens nothing');
select throws_ok($$select * from crm.fn_start_conversation('crystal-clean', 'Ada', null, null, 'Hello', sha256('t2'::bytea), null)$$,
  'P0001', 'VALIDATION_FAILED', 'an email or a phone number is required');
select throws_ok($$select * from crm.fn_start_conversation('nowhere', 'Ada', 'a@b.co', null, 'Hello', sha256('t3'::bytea), null)$$,
  'P0001', 'VALIDATION_FAILED', 'only known topics');
select tests.remember('m1', crm.fn_guest_send_message(sha256('visitor-token-1'::bytea), 'text', 'Also the kitchen, please.', null, null, null, null, null,
  '00000000-0000-4000-8000-000000000282'));
select is(crm.fn_guest_send_message(sha256('visitor-token-1'::bytea), 'text', 'Also the kitchen, please.', null, null, null, null, null,
  '00000000-0000-4000-8000-000000000282'), tests.id('m1'), 'a double tap sends one message');
select throws_ok(format($$select crm.fn_guest_send_message(sha256('visitor-token-1'::bytea), 'image', '', 'chat/%s/%s.jpg', 'image/jpeg', null, 1000, null, null)$$,
  gen_random_uuid(), gen_random_uuid()), '23514', null, 'denied: a file must sit in this chat''s own folder');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok($$select count(*) from crm.messages$$, '42501', null, 'denied: visitors cannot read messages directly');
select throws_ok($$select crm.fn_guest_thread(sha256('visitor-token-1'::bytea))$$, '42501', null, 'denied: visitors cannot call the chat functions themselves');
select tests.reset_role();
select tests.act_as(tests.id('fs'), 'aal1');
select throws_ok($$select count(*) from crm.conversation_tokens$$, '42501', null, 'denied: staff cannot read chat tokens');
select throws_ok($$select crm.fn_guest_thread(sha256('visitor-token-1'::bytea))$$, '42501', null, 'denied: staff cannot open a chat by token');
select tests.reset_role();

select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('c1') and type = 'chat.conversation.started'), 1, 'one alert for the new chat');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('c1') and type = 'chat.message.received'), 0,
  'a second message before anyone reads it does not alert again');
select ok((select payload = jsonb_build_object('reference', (select reference from crm.conversations where id = tests.id('c1')))
  from core.domain_events where aggregate_id = tests.id('c1') and type = 'chat.conversation.started'), 'the event carries the reference only');
select ntf.fn_route_event(id) from core.domain_events where aggregate_id = tests.id('c1') and type = 'chat.conversation.started';
select ok(exists (select 1 from ntf.notifications n join core.domain_events e on e.id = n.event_id
  where e.aggregate_id = tests.id('c1') and n.recipient_id = tests.id('cc') and n.deep_link = '/admin/messages/' || tests.id('c1')), 'the Crystal Clean manager is alerted with a link to the chat');

-- Staff side.
select tests.act_as(tests.id('cc'), 'aal1');
select is((select count(*)::int from crm.fn_staff_conversations('open') where id = tests.id('c1') and unread), 1, 'allowed: the business manager sees the unread chat');
select is(crm.fn_staff_unread_count(), 1, 'the unread count for the tab badge');
select is(jsonb_array_length(crm.fn_staff_thread(tests.id('c1')) -> 'messages'), 3, 'the whole thread, with the contact details');
select lives_ok(format('select crm.fn_staff_send_message(%L, ''text'', ''Yes, Saturday works. Morning or afternoon?'', null, null, null, null, null, null)', tests.id('c1')),
  'allowed: the manager replies');
select is(crm.fn_staff_unread_count(), 0, 'replying marks the chat read');
select lives_ok(format('select crm.fn_conversation_transition(%L, ''closed'')', tests.id('c1')), 'allowed: the manager closes the chat');
select tests.reset_role();
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('c1') and type = 'chat.reply.sent'), 1, 'the reply is an event for the customer email');
select is((select to_status::text from crm.conversation_status_history where conversation_id = tests.id('c1') order by created_at desc, id desc limit 1), 'closed', 'closing writes history');

select tests.act_as_service();
select lives_ok($$select crm.fn_guest_send_message(sha256('visitor-token-1'::bytea), 'text', 'Morning, please.', null, null, null, null, null, null)$$, 'the visitor answers');
select tests.reset_role();
select is((select status::text from crm.conversations where id = tests.id('c1')), 'open', 'a new message reopens a closed chat');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('c1') and type = 'chat.message.received'), 1, 'and alerts the team again');

-- Other staff.
select tests.act_as(tests.id('co'), 'aal1');
select is((select count(*)::int from crm.fn_staff_conversations('all') where id = tests.id('c1')), 0, 'denied: another business does not see the chat');
select throws_ok(format('select crm.fn_staff_thread(%L)', tests.id('c1')), '42501', null, 'denied: another business cannot open it');
select is((select count(*)::int from crm.messages where conversation_id = tests.id('c1')), 0, 'denied: RLS hides its messages too');
select tests.reset_role();
select tests.act_as_service();
select tests.remember('c2', (select conversation_id from crm.fn_start_conversation('general', 'Bisi Ade', null, '+2348039876543', 'Who do I talk to about partnerships?', sha256('visitor-token-2'::bytea), null)));
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select is((select count(*)::int from crm.fn_staff_conversations('all') where id = tests.id('c2')), 0, 'denied: a business manager does not see general questions');
select tests.reset_role();
select tests.act_as(tests.id('gm'), 'aal1');
select is((select count(*)::int from crm.fn_staff_conversations('all') where id in (tests.id('c1'), tests.id('c2'))), 2, 'allowed: the general manager sees every chat');
select tests.reset_role();
select tests.act_as(tests.id('fs'), 'aal1');
select throws_ok(format('select crm.fn_staff_send_message(%L, ''text'', ''hi'', null, null, null, null, null, null)', tests.id('c1')),
  '42501', null, 'denied: field staff do not answer chats');
select tests.reset_role();

select * from finish();
rollback;
