begin;
select plan(19);
select tests.remember('manager', tests.create_user('phase-rls-manager@example.test', 'RLS Manager'));
select tests.remember('other', tests.create_user('phase-rls-other@example.test', 'Other Unit'));
select tests.grant_role(tests.id('manager'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('other'), 'unit_manager', 'coaching');

select tests.act_as_anon();
select throws_ok('select * from ops.cleaning_services', '42501', null, 'denied: anon services');
select throws_ok('select * from ops.service_areas', '42501', null, 'denied: anon areas table');
select throws_ok('select * from ops.cleaning_catalogue', '42501', null, 'denied: anon catalogue');
select throws_ok('select * from ops.quote_lines', '42501', null, 'denied: anon quote lines');
select throws_ok('select * from ops.quote_status_history', '42501', null, 'denied: anon quote history');
select throws_ok('select * from ops.booking_status_history', '42501', null, 'denied: anon booking history');
select throws_ok('select * from ops.job_photos', '42501', null, 'denied: anon job photos');
select throws_ok('select * from ops.cancellation_policies', '42501', null, 'denied: anon cancellation policy');
select tests.reset_role();

select tests.act_as(tests.id('manager'));
select is((select count(*)::int from ops.cleaning_services), 4, 'allowed: manager sees seeded service rules');
select lives_ok('select ops.fn_save_service_area(null, ''Calabar'', ''Municipal'', true)', 'allowed: manager saves area');
select lives_ok('select ops.fn_save_cancellation_policy((select id from core.business_units where slug = ''crystal-clean''), 24, 50)', 'allowed: manager saves policy');
select throws_ok('update ops.cleaning_services set deposit_percent = 99', '42501', null, 'denied: direct service rule write');
select tests.reset_role();

select tests.act_as(tests.id('other'));
select is((select count(*)::int from ops.cleaning_services), 0, 'denied: other unit cannot read service rules');
select is((select count(*)::int from ops.service_areas), 0, 'denied: other unit cannot read areas');
select is((select count(*)::int from ops.cleaning_catalogue), 0, 'denied: other unit cannot read catalogue');
select is((select count(*)::int from ops.cancellation_policies), 0, 'denied: other unit cannot read policy');
select throws_ok('select ops.fn_save_service_area(null, ''Calabar'', ''Wrong'', true)', '42501', 'FORBIDDEN', 'denied: other unit cannot write area');
select tests.reset_role();

select tests.act_as_service();
select is((select count(*)::int from ops.service_areas where area = 'Municipal'), 1, 'allowed: saved area exists');
select is((select refund_percent from ops.cancellation_policies where business_unit_id = (select id from core.business_units where slug = 'crystal-clean')), 50, 'allowed: saved policy exists');
select tests.reset_role();
select * from finish();
rollback;
