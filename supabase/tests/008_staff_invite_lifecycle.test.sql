begin;
select plan(12);

select tests.remember('owner', tests.create_user('o8@example.test', 'Owner'));
select tests.remember('gm', tests.create_user('gm8@example.test', 'Manager'));
select tests.remember('cc', tests.create_user('cc8@example.test', 'CC'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.grant_role(tests.id('gm'), 'general_manager');
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

-- invitable roles come from one column
select tests.act_as(tests.id('gm'), 'aal2');
select is((select count(*)::int from core.fn_invitable_roles()), 6, 'general manager may offer the six unit roles');
select ok(not exists (select 1 from core.fn_invitable_roles() where key in ('owner', 'finance_officer')), 'never owner or finance');
select tests.remember('i1', core.fn_create_invite('new8@example.test', 'field_staff', array[tests.unit('crystal-clean')], extensions.digest('t1', 'sha256')));
select tests.remember('i2', core.fn_create_invite('NEW8@example.test ', 'field_staff', array[tests.unit('crystal-clean')], extensions.digest('t2', 'sha256')));
select is((select count(*)::int from core.staff_invites where email = 'new8@example.test' and revoked_at is null), 1,
  'inviting the same person to the same role again replaces the earlier link');
select is((select count(*)::int from core.staff_invites), 2, 'the inviter sees the invitations they sent');
select tests.reset_role();

select tests.act_as(tests.id('cc'));
select is((select count(*)::int from core.fn_invitable_roles()), 0, 'denied: unit manager has no staff.invite and is offered nothing');
select throws_ok(format('select core.fn_revoke_invite(%L)', tests.id('i2')), '42501', 'FORBIDDEN', 'denied: others cannot cancel an invitation');
select tests.reset_role();

select tests.act_as(tests.id('gm'), 'aal2');
select lives_ok(format('select core.fn_revoke_invite(%L)', tests.id('i2')), 'the inviter cancels their invitation');
select tests.reset_role();
select tests.act_as_anon();
select is((select state from core.fn_invite_preview(extensions.digest('t2', 'sha256'))), 'revoked', 'a cancelled link says so');
select tests.reset_role();

-- last owner guard
select tests.act_as(tests.id('owner'), 'aal2');
select throws_ok(format('select core.fn_revoke_membership(%L)', (select id from core.staff_memberships where user_id = tests.id('owner'))),
  'P0001', 'VALIDATION_FAILED', 'the last owner cannot be removed');
select lives_ok(format('select core.fn_revoke_membership(%L)', (select id from core.staff_memberships where user_id = tests.id('cc'))),
  'owner removes a unit manager');
select tests.reset_role();
select is((select count(*)::int from core.staff_memberships where user_id = tests.id('cc')), 0, 'access is gone');
select tests.remember('owner_m', (select id from core.staff_memberships where user_id = tests.id('owner')));
select tests.act_as(tests.id('gm'), 'aal2');
select throws_ok(format('select core.fn_revoke_membership(%L)', tests.id('owner_m')),
  '42501', 'FORBIDDEN', 'denied: general manager cannot remove access');
select tests.reset_role();

select * from finish();
rollback;
