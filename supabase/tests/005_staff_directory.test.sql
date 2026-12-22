begin;
select plan(6);

select tests.remember('cc_mgr', tests.create_user('cc@example.test', 'Chioma Manager'));
select tests.remember('coach', tests.create_user('coach@example.test', 'Kemi Coach'));
select tests.remember('field', tests.create_user('field@example.test', 'Femi Field'));
select tests.remember('cust', tests.create_user('cust@example.test', 'A Customer'));
select tests.grant_role(tests.id('cc_mgr'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('coach'), 'coach', 'coaching');
select tests.grant_role(tests.id('field'), 'field_staff', 'crystal-clean');

select tests.act_as(tests.id('cc_mgr'));
select is((select array_agg(full_name order by full_name) from crm.fn_assignable_staff(tests.unit('crystal-clean'))),
  array['Chioma Manager'], 'assignable staff are those who can read enquiries in the unit');
select is((select count(*)::int from crm.fn_assignable_staff(tests.unit('coaching'))), 0,
  'denied: cannot list staff of a unit you do not work in');
select is((select count(*)::int from core.fn_staff_names(array[tests.id('coach'), tests.id('field')])), 2, 'staff see colleague names');
select is((select count(*)::int from core.fn_staff_names(array[tests.id('cust')])), 0, 'customer names are never returned');
select tests.reset_role();

select tests.act_as(tests.id('cust'));
select is((select count(*)::int from core.fn_staff_names(array[tests.id('cc_mgr')])), 0, 'denied: customers cannot list staff');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok($$ select * from core.fn_staff_names(array[]::uuid[]) $$, '42501', null, 'denied: anon cannot call');
select tests.reset_role();

select * from finish();
rollback;
