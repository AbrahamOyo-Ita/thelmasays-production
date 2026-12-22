begin;
select plan(6);
select tests.act_as_service();
insert into ops.coaching_session_types (key, name, description, duration_minutes, mode, fee_kobo, fee_approved,
  minimum_notice_minutes, buffer_before_minutes, buffer_after_minutes, hold_minutes, enquiry_only)
values ('test-session', 'Test session', 'For booking tests', 60, 'virtual', 5000000, false, 120, 15, 15, 15, false);
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from ops.coaching_session_types', '42501', null, 'anonymous users cannot read raw session settings');
select is((select fee_kobo from core.fn_public_coaching_session_types() where key = 'test-session'), null::bigint,
  'unapproved fee is never exposed');
select is((select count(*)::int from core.fn_public_coaching_session_types() where key = 'test-session'), 1,
  'bookable session type appears publicly');
select tests.reset_role();
select tests.act_as_service();
update ops.coaching_session_types set fee_approved = true where key = 'test-session';
select tests.reset_role();
select tests.act_as_anon();
select is((select fee_kobo from core.fn_public_coaching_session_types() where key = 'test-session'), 5000000::bigint,
  'approved fee is shown in kobo');
select tests.reset_role();
select tests.act_as_service();
update ops.coaching_session_types set enquiry_only = true where key = 'test-session';
select tests.reset_role();
select tests.act_as_anon();
select is((select fee_kobo from core.fn_public_coaching_session_types() where key = 'test-session'), null::bigint,
  'enquiry-only type never advertises a checkout fee');
select is((select enquiry_only from core.fn_public_coaching_session_types() where key = 'test-session'), true,
  'enquiry-only status is public');
select tests.reset_role();
select * from finish();
rollback;
