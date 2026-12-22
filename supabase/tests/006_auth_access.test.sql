begin;
select plan(11);

select tests.remember('owner', tests.create_user('owner@example.test', 'Owner'));
select tests.remember('cc_mgr', tests.create_user('cc@example.test', 'CC Manager'));
select tests.remember('fin', tests.create_user('fin@example.test', 'Finance'));
select tests.remember('gm', tests.create_user('gm@example.test', 'GM'));
select tests.remember('cust', tests.create_user('cust@example.test', 'Customer'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.grant_role(tests.id('cc_mgr'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('fin'), 'finance_officer');
select tests.grant_role(tests.id('gm'), 'general_manager');

select tests.act_as(tests.id('owner'));
select is((select needs_mfa from core.fn_my_access()), true, 'owner must use two-step verification');
select tests.reset_role();
select tests.act_as(tests.id('fin'));
select is((select needs_mfa from core.fn_my_access()), true, 'finance must use two-step verification');
select tests.reset_role();
select tests.act_as(tests.id('gm'));
select is((select needs_mfa from core.fn_my_access()), true, 'staff.invite holders must use two-step verification');
select tests.reset_role();
select tests.act_as(tests.id('cc_mgr'));
select is((select row(is_staff, needs_mfa, full_name)::text from core.fn_my_access()), '(t,f,"CC Manager")', 'unit manager: staff, MFA optional');
select tests.reset_role();
select tests.act_as(tests.id('cust'));
select is((select is_staff from core.fn_my_access()), false, 'customers are not staff');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok($$ select * from core.fn_my_access() $$, '42501', null, 'denied: anon cannot call fn_my_access');
select tests.reset_role();

-- invite preview
insert into core.staff_invites (email, role_id, business_unit_ids, token_hash, invited_by)
select 'new@example.test', r.id, array[tests.unit('crystal-clean')], extensions.digest('tok-valid', 'sha256'), tests.id('owner')
from core.roles r where r.key = 'unit_manager';
insert into core.staff_invites (email, role_id, token_hash, invited_by, expires_at)
select 'old@example.test', r.id, extensions.digest('tok-old', 'sha256'), tests.id('owner'), now() - interval '1 hour'
from core.roles r where r.key = 'field_staff';

select tests.act_as_anon();
select is((select row(email, role_name, unit_names, state)::text from core.fn_invite_preview(extensions.digest('tok-valid', 'sha256'))),
  '(new@example.test,"Business unit manager","{""Crystal Clean""}",valid)', 'anon sees the invite behind a valid token');
select is((select state from core.fn_invite_preview(extensions.digest('tok-old', 'sha256'))), 'expired', 'expired invites say so');
select is((select count(*)::int from core.fn_invite_preview(extensions.digest('guess', 'sha256'))), 0, 'a wrong token reveals nothing');
select throws_ok($$ select count(*) from core.staff_invites $$, '42501', null, 'denied: anon cannot list invites');
select tests.reset_role();

-- accept flow (FND-ID-04): email must match
select tests.remember('newbie', tests.create_user('new@example.test', 'New Person'));
select tests.act_as(tests.id('newbie'));
select core.fn_accept_invite(extensions.digest('tok-valid', 'sha256'));
select is((select is_staff from core.fn_my_access()), true, 'accepting the invite grants staff access');
select tests.reset_role();

select * from finish();
rollback;
