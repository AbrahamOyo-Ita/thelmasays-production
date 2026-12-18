begin;
select plan(35);

-- structure
select has_schema(s) from unnest(array['core','crm','ops','fin','ntf','cms','audit','rpt']) s;
select is((select count(*)::int from core.roles where is_system), 14, '14 system roles are seeded');
select is((select count(*)::int from core.business_units where status = 'active'), 9, '9 business units are seeded');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('core','crm','ops','fin','ntf','cms','audit','rpt') and c.relkind in ('r','p') and not c.relrowsecurity),
          0, 'RLS is enabled on every table in the app schemas');
select ok(core.uuid_v7()::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-7', 'uuid_v7 sets version 7');
select tests.remember('u1', core.uuid_v7());
select pg_sleep(0.005);
select ok(tests.id('u1') < core.uuid_v7(), 'uuid_v7 is time ordered across milliseconds');

-- users
select tests.remember('owner', tests.create_user('owner@example.test', 'Owner'));
select tests.remember('cc_mgr', tests.create_user('cc@example.test', 'CC Manager'));
select tests.remember('fin', tests.create_user('fin@example.test', 'Finance'));
select tests.remember('gm', tests.create_user('gm@example.test', 'GM'));
select tests.remember('customer', tests.create_user('cust@example.test', 'Customer'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.grant_role(tests.id('cc_mgr'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('fin'), 'finance_officer');
select tests.grant_role(tests.id('gm'), 'general_manager');

select is((select full_name from core.profiles where id = tests.id('customer')), 'Customer', 'a profile is created with each user');

-- FND-AUTH-04: sensitive keys can never be added to a manager or technical admin role
select throws_ok($$ insert into core.role_permissions select id, 'finance.read' from core.roles where key = 'general_manager' $$,
  '42501', 'SENSITIVE_PERMISSION_NOT_ALLOWED', 'general manager cannot hold finance.read');
select throws_ok($$ insert into core.role_permissions select id, 'coaching.private_notes.read' from core.roles where key = 'tech_admin' $$,
  '42501', 'SENSITIVE_PERMISSION_NOT_ALLOWED', 'technical admin cannot hold private coaching notes');

-- unit scoping
select tests.act_as(tests.id('cc_mgr'));
select ok(core.auth_has_permission('crm.enquiry.read', tests.unit('crystal-clean')), 'unit manager has crm.enquiry.read in their unit');
select ok(not core.auth_has_permission('crm.enquiry.read', tests.unit('coaching')), 'denied: unit manager has no access to another unit');
select ok(not core.auth_has_permission('crm.enquiry.read'), 'denied: unit grant is not a global grant');
select ok(not core.auth_has_permission('finance.read', tests.unit('crystal-clean')), 'denied: unit manager has no finance');
select is((select count(*)::int from core.staff_memberships), 1, 'staff see only their own memberships');
select is((select count(*)::int from core.profiles), 1, 'denied: staff without staff.manage see only their own profile');
select tests.reset_role();

-- sensitive permissions need MFA (aal2)
select tests.act_as(tests.id('fin'), 'aal1');
select ok(not core.auth_has_permission('finance.read', tests.unit('crystal-clean')), 'denied: finance without MFA');
select tests.reset_role();
select tests.act_as(tests.id('fin'), 'aal2');
select ok(core.auth_has_permission('finance.read', tests.unit('crystal-clean')), 'finance with MFA in any unit');
select tests.reset_role();

select tests.act_as(tests.id('gm'), 'aal2');
select ok(not core.auth_has_permission('finance.read', tests.unit('crystal-clean')), 'denied: general manager never sees finance');
select ok(core.auth_has_permission('crm.enquiry.read', tests.unit('coaching')), 'general manager reads enquiries in every unit');
select throws_ok($$ select core.fn_create_role('my_role', 'My role', array['crm.enquiry.read']) $$,
  '42501', 'FORBIDDEN', 'denied: general manager cannot create roles');
select tests.reset_role();

-- custom roles
select tests.act_as(tests.id('owner'), 'aal2');
select lives_ok($$ select core.fn_create_role('front_desk', 'Front desk', array['crm.enquiry.read', 'crm.note.write']) $$,
  'owner creates a custom role');
select tests.reset_role();
select is((select count(*)::int from core.role_permissions rp join core.roles r on r.id = rp.role_id where r.key = 'front_desk'), 2,
  'custom role has exactly the chosen permissions');
select is((select count(*)::int from audit.log where action = 'role.created'), 1, 'role creation is audited');

-- FND-AUTH-05: revocation applies on the next query
select tests.act_as(tests.id('cc_mgr'));
select ok(core.auth_has_permission('booking.read', tests.unit('crystal-clean')), 'before revoke: access');
select tests.reset_role();
delete from core.staff_memberships where user_id = tests.id('cc_mgr');
select tests.act_as(tests.id('cc_mgr'));
select ok(not core.auth_has_permission('booking.read', tests.unit('crystal-clean')), 'after revoke: no access on the next query');
select tests.reset_role();

-- anon
select tests.act_as_anon();
select is((select count(*)::int from core.business_units), 9, 'anon can read active business units');
select throws_ok($$ select count(*) from core.profiles $$, '42501', null, 'denied: anon cannot read profiles');
select throws_ok($$ select count(*) from core.staff_memberships $$, '42501', null, 'denied: anon cannot read memberships');
select tests.reset_role();

select * from finish();
rollback;
