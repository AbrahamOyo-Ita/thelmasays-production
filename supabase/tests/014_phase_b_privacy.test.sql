begin;
select plan(7);
select tests.remember('coach', tests.create_user('phase-b-coach@example.test', 'Coach'));
select tests.remember('other', tests.create_user('phase-b-other@example.test', 'Other'));
select tests.grant_role(tests.id('coach'), 'coach', 'coaching');
select tests.grant_role(tests.id('other'), 'coach', 'coaching');
select tests.act_as_service();
select tests.remember('customer', (select customer_id from crm.fn_intake_enquiry('coaching', 'session', 'web_form',
  'Private Client', 'phase-b-client@example.test', null)));
select tests.remember('note', ops.fn_save_coaching_private_record(tests.id('customer'), tests.id('coach'),
  'Preparation note', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
select tests.reset_role();

select tests.act_as_anon();
select throws_ok('select * from ops.coaching_private_records', '42501', null, 'anon cannot read private notes');
select tests.reset_role();
select tests.act_as(tests.id('other'), 'aal2');
select is((select count(*)::int from ops.coaching_private_records), 0, 'unassigned coach sees no private note');
select tests.reset_role();
select tests.act_as(tests.id('coach'), 'aal1');
select is((select count(*)::int from ops.coaching_private_records), 0, 'assigned coach needs MFA for private note');
select tests.reset_role();
select tests.act_as(tests.id('coach'), 'aal2');
select is((select count(*)::int from ops.coaching_private_records), 1, 'assigned coach with MFA reads note');
select throws_ok('update ops.coaching_private_records set body = ''changed''', '42501', null, 'direct note writes denied');
select tests.reset_role();
select tests.act_as_service();
select is((select count(*)::int from ops.coaching_private_records where id = tests.id('note')), 1, 'record stored once');
select tests.reset_role();
select is((select count(*)::int from ops.coaching_private_records where id = tests.id('note')), 1, 'record persists after role reset');
select * from finish();
rollback;
