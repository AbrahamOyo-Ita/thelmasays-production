begin;
select plan(5);

select tests.remember('owner', tests.create_user('owner-invites@example.test', 'Owner'));
select tests.remember('gm', tests.create_user('gm-invites@example.test', 'Manager'));
select tests.remember('worker', tests.create_user('worker-invites@example.test', 'Worker'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.grant_role(tests.id('gm'), 'general_manager');
select tests.grant_role(tests.id('worker'), 'field_staff', 'crystal-clean');

select tests.act_as(tests.id('owner'), 'aal2');
select lives_ok($$ select core.fn_create_invite('owner-choice@example.test', 'finance_officer', null, extensions.digest('owner-choice', 'sha256')) $$,
  'owner may invite a global sensitive role');
select tests.reset_role();

select tests.act_as(tests.id('gm'), 'aal2');
select lives_ok($$ select core.fn_create_invite('manager-choice@example.test', 'field_staff', array[tests.unit('crystal-clean')], extensions.digest('manager-choice', 'sha256')) $$,
  'general manager may invite unit-scoped field staff');
select throws_ok($$ select core.fn_create_invite('global@example.test', 'field_staff', null, extensions.digest('global-choice', 'sha256')) $$,
  '42501', 'FORBIDDEN', 'general manager cannot invite globally');
select throws_ok($$ select core.fn_create_invite('owner@example.test', 'owner', array[tests.unit('crystal-clean')], extensions.digest('owner-role', 'sha256')) $$,
  '42501', 'FORBIDDEN', 'general manager cannot invite an owner');
select tests.reset_role();

select tests.act_as(tests.id('worker'), 'aal2');
select throws_ok($$ select core.fn_create_invite('worker-choice@example.test', 'field_staff', array[tests.unit('crystal-clean')], extensions.digest('worker-choice', 'sha256')) $$,
  '42501', 'FORBIDDEN', 'field staff cannot send invitations');
select tests.reset_role();

select * from finish();
rollback;
