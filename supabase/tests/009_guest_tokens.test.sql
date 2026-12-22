begin;
select plan(12);

select tests.act_as_service();
select tests.remember('a', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'deep', 'web_form', 'Guest A', 'a9@example.test', null,
  '{"preferredDate":"2027-01-10","timeWindow":"morning","area":"Lekki"}'::jsonb)));
select tests.remember('b', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Guest B', 'b9@example.test', null)));
select lives_ok(format('select core.fn_issue_guest_token(%L, %L, extensions.digest(%L, %L))', 'enquiry', tests.id('a'), 'tok-a', 'sha256'), 'server issues a token');
select lives_ok(format('select core.fn_issue_guest_token(%L, %L, extensions.digest(%L, %L))', 'enquiry', tests.id('b'), 'tok-b', 'sha256'), 'token for B');
select tests.reset_role();
create temp table refs as select id, reference from crm.enquiries where id in (tests.id('a'), tests.id('b'));
grant select on refs to anon, authenticated;

select tests.act_as_anon();
select is((select status::text from core.fn_guest_enquiry_status((select reference from refs where id = tests.id('a')), extensions.digest('tok-a', 'sha256'))),
  'new', 'reference plus its token opens the status');
select is((select area from core.fn_guest_enquiry_status((select lower(reference) from refs where id = tests.id('a')), extensions.digest('tok-a', 'sha256'))),
  'Lekki', 'reference is case-insensitive and shows only safe details');
select is((select count(*)::int from core.fn_guest_enquiry_status((select reference from refs where id = tests.id('a')), extensions.digest('tok-b', 'sha256'))),
  0, 'denied: token for B cannot open A');
select is((select count(*)::int from core.fn_guest_enquiry_status((select reference from refs where id = tests.id('a')), extensions.digest('wrong', 'sha256'))),
  0, 'denied: tampered token');
select throws_ok(format('select core.fn_issue_guest_token(%L, %L, extensions.digest(%L, %L))', 'enquiry', tests.id('a'), 'x', 'sha256'),
  '42501', null, 'denied: anon cannot issue tokens');
select throws_ok('select * from core.guest_tokens', '42501', null, 'denied: anon cannot read the token table');
select tests.reset_role();

update core.guest_tokens set expires_at = now() - interval '1 second' where record_id = tests.id('b');
select tests.act_as_anon();
select is((select count(*)::int from core.fn_guest_enquiry_status((select reference from refs where id = tests.id('b')), extensions.digest('tok-b', 'sha256'))),
  0, 'denied: expired after 90 days');
select tests.reset_role();

select tests.remember('coach', tests.create_user('coach9@example.test', 'Coach'));
select tests.grant_role(tests.id('coach'), 'coach', 'crystal-clean');
select tests.act_as(tests.id('coach'));
select throws_ok(format('select core.fn_revoke_guest_tokens(%L, %L)', 'enquiry', tests.id('a')), '42501', 'FORBIDDEN', 'denied: no enquiry write, no revoke');
select tests.reset_role();

select tests.remember('cc', tests.create_user('cc9@example.test', 'CC'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');
select tests.act_as(tests.id('cc'));
select is(core.fn_revoke_guest_tokens('enquiry', tests.id('a')), 1, 'unit manager revokes the link');
select tests.reset_role();
select tests.act_as_anon();
select is((select count(*)::int from core.fn_guest_enquiry_status((select reference from refs where id = tests.id('a')), extensions.digest('tok-a', 'sha256'))),
  0, 'revoked link stops working');
select tests.reset_role();

select * from finish();
rollback;
