begin;
select plan(21);

select tests.remember('owner', tests.create_user('o14@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('gm', tests.create_user('g14@example.test', 'General Manager'));
select tests.grant_role(tests.id('gm'), 'general_manager');
select tests.remember('mgr', tests.create_user('m14@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('mgr'), 'unit_manager', 'crystal-clean');
select tests.remember('tech', tests.create_user('t14@example.test', 'Tech'));
select tests.grant_role(tests.id('tech'), 'tech_admin');

-- Denied: no permission, no two-step sign-in, no reason.
select tests.act_as(tests.id('mgr'), 'aal2');
select throws_ok(format('select core.fn_break_glass(%L, %L)', tests.unit('training'), 'Covering for a sick manager today'), '42501', 'FORBIDDEN', 'denied: a business manager cannot open emergency access');
select tests.reset_role();
select tests.act_as(tests.id('tech'), 'aal1');
select throws_ok(format('select core.fn_break_glass(%L, %L)', tests.unit('training'), 'Covering for a sick manager today'), '42501', 'FORBIDDEN', 'denied: needs two-step sign-in');
select is(core.auth_has_permission('training.manage', tests.unit('training')), false, 'tech admin has no training access before');
select tests.reset_role();
select tests.act_as(tests.id('tech'), 'aal2');
select throws_ok(format('select core.fn_break_glass(%L, %L)', tests.unit('training'), 'urgent'), 'P0001', 'VALIDATION_FAILED', 'denied: a reason of at least 10 characters is required');

-- Allowed: a reasoned grant gives manager permissions in that business only, never sensitive ones.
select tests.remember('grant', core.fn_break_glass(tests.unit('training'), 'Customer waiting, manager unreachable'));
select is(core.auth_has_permission('training.manage', tests.unit('training')), true, 'grant gives manager permissions in that business');
select is(core.auth_has_permission('crm.enquiry.read', tests.unit('training')), true, 'including reading enquiries');
select is(core.auth_has_permission('training.manage', tests.unit('crystal-clean')), false, 'not in another business');
select is(core.auth_has_permission('training.manage'), false, 'not as a global permission');
select is(core.auth_has_permission('finance.read', tests.unit('training')), false, 'never finance (FND-AUTH-04)');
select is(core.auth_has_permission('coaching.private_notes.read', tests.unit('training')), false, 'never private notes');
select ok(tests.unit('training') in (select core.auth_units_with('training.manage')), 'the business appears in unit lists');
select throws_ok(format('select core.fn_break_glass(%L, %L)', tests.unit('training'), 'Need one more hour please'), 'P0001', 'VALIDATION_FAILED', 'cannot be extended while active');
select is((select count(*)::int from core.break_glass_grants), 1, 'holder sees own grant');
select tests.reset_role();

-- Written down and alerted.
select is((select metadata ->> 'reason' from audit.log where action = 'break_glass.started' and target_id = tests.id('grant')), 'Customer waiting, manager unreachable', 'audit row keeps the reason');
select is((select payload from core.domain_events where type = 'break_glass.started' and aggregate_id = tests.id('grant')), jsonb_build_object('grant_id', tests.id('grant')), 'event carries the id only');
select is((select priority from ntf.rules where event_type = 'break_glass.started'), 'critical', 'owner alert is Critical');
select tests.act_as(tests.id('mgr'), 'aal1');
select is((select count(*)::int from core.break_glass_grants), 0, 'denied: other staff cannot see grants');
select tests.reset_role();

-- Expiry: after an hour the permission is gone.
update core.break_glass_grants set created_at = now() - interval '61 minutes', expires_at = now() - interval '1 minute' where id = tests.id('grant');
select tests.act_as(tests.id('tech'), 'aal2');
select is(core.auth_has_permission('training.manage', tests.unit('training')), false, 'expired grant gives nothing');
-- A new grant needs a new reason, and ending it early removes access at once.
select tests.remember('grant2', core.fn_break_glass(tests.unit('training'), 'Second emergency, new reason'));
select core.fn_end_break_glass(tests.id('grant2'));
select is(core.auth_has_permission('training.manage', tests.unit('training')), false, 'ended grant gives nothing');
select tests.reset_role();
select is((select count(*)::int from audit.log where action = 'break_glass.ended' and target_id = tests.id('grant2')), 1, 'ending is audited');

select tests.act_as(tests.id('owner'), 'aal2');
select is((select count(*)::int from core.break_glass_grants), 2, 'the owner sees every grant');
select tests.reset_role();

select * from finish();
rollback;
