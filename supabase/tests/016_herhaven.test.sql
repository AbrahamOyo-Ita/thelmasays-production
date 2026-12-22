begin;
select plan(34);

select tests.remember('hh', tests.create_user('h16@example.test', 'HerHaven Manager'));
select tests.grant_role(tests.id('hh'), 'unit_manager', 'herhaven');
select tests.remember('cc', tests.create_user('c16@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

-- A paid mentorship cohort with 1 place and a short application form.
select tests.act_as(tests.id('hh'), 'aal1');
select tests.remember('prog', ops.fn_save_programme(null, tests.unit('herhaven'), 'mentorship-16', 'Mentorship Circle', 'Six months with a mentor.', 'mentorship'));
select throws_ok(format('select ops.fn_set_application_form(%L, %L)', tests.id('prog'), '[{"id":"why","label":"Why","kind":"essay"}]'), 'P0001', 'VALIDATION_FAILED', 'only the fixed field types');
select throws_ok(format('select ops.fn_set_application_form(%L, %L)', tests.id('prog'), '[{"id":"pick","label":"Track","kind":"choice","options":["Only one"]}]'), 'P0001', 'VALIDATION_FAILED', 'a choice needs 2 or more options');
select lives_ok(format('select ops.fn_set_application_form(%L, %L)', tests.id('prog'),
  '[{"id":"why","label":"Why do you want a mentor?","kind":"long_text","required":true},{"id":"track","label":"Track","kind":"choice","options":["Career","Business"],"required":true},{"id":"cv","label":"CV","kind":"file"}]'),
  'manager saves a three-question form');
select ops.fn_programme_transition(tests.id('prog'), 'published');
select tests.remember('cohort', ops.fn_save_cohort(null, tests.id('prog'), 'Spring', current_date + 30, current_date + 200, '', 'Calabar', 1, 2500000, null));
select ops.fn_cohort_transition(tests.id('cohort'), 'open');
select tests.reset_role();

-- Denied: another business.
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select ops.fn_set_application_form(%L, ''[]'')', tests.id('prog')), '42501', 'FORBIDDEN', 'denied: another business cannot edit the form');
select tests.reset_role();

-- Public list shows it; the training list does not; direct registration is refused.
select tests.act_as_anon();
select is((select count(*)::int from ops.fn_public_herhaven() where cohort_id = tests.id('cohort')), 1, 'listed on HerHaven');
select is((select count(*)::int from ops.fn_public_cohorts() where cohort_id = tests.id('cohort')), 0, 'not listed on Training');
select throws_ok(format('select ops.fn_apply(%L, %L, %L, null, ''[]'', gen_random_uuid())', tests.id('cohort'), 'Ada', 'a@b.c'), '42501', null, 'denied: anon cannot apply directly');
select throws_ok('select * from ops.applications', '42501', null, 'denied: anon cannot read applications');
select tests.reset_role();
select tests.act_as_service();
select throws_ok(format('select ops.fn_register_for_cohort(%L, %L, %L, null, gen_random_uuid())', tests.id('cohort'), 'Ada', 'r16@example.test'), 'P0001', 'VALIDATION_FAILED', 'HerHaven cohorts take applications, not registrations');

-- Applying: answers checked against the form.
select throws_ok(format('select ops.fn_apply(%L, %L, %L, null, %L, gen_random_uuid())', tests.id('cohort'), 'Ada Obi', 'ada16@example.test', '[{"id":"track","value":"Career"}]'), 'P0001', 'VALIDATION_FAILED', 'required answer missing');
select throws_ok(format('select ops.fn_apply(%L, %L, %L, null, %L, gen_random_uuid())', tests.id('cohort'), 'Ada Obi', 'ada16@example.test', '[{"id":"why","value":"Growth"},{"id":"track","value":"Sports"}]'), 'P0001', 'VALIDATION_FAILED', 'choice must be one of the options');
select throws_ok(format('select ops.fn_apply(%L, %L, %L, null, %L, gen_random_uuid())', tests.id('cohort'), 'Ada Obi', 'ada16@example.test', '[{"id":"why","value":"Growth"},{"id":"track","value":"Career"},{"id":"cv","value":"../../etc/passwd"}]'), 'P0001', 'VALIDATION_FAILED', 'file answers must be stored paths');
select tests.remember('a1', (select application_id from ops.fn_apply(tests.id('cohort'), 'Ada Obi', 'ada16@example.test', null,
  '[{"id":"why","value":"I want to grow my business."},{"id":"track","value":"Business"},{"id":"extra","value":"ignored"}]', '00000000-0000-4000-8000-000000016001')));
select is((select created from ops.fn_apply(tests.id('cohort'), 'Ada Obi', 'ada16@example.test', null, '[]', '00000000-0000-4000-8000-000000016001')), false, 'same Idempotency-Key returns the same application');
select throws_ok(format('select ops.fn_apply(%L, %L, %L, null, %L, gen_random_uuid())', tests.id('cohort'), 'Ada Again', 'ADA16@example.test', '[{"id":"why","value":"x"},{"id":"track","value":"Career"}]'), 'P0001', 'DUPLICATE_APPLICATION', 'one live application per email');
select is((select jsonb_array_length(answers) from ops.applications where id = tests.id('a1')), 2, 'unknown answers are dropped');
select ok((select reference from ops.applications where id = tests.id('a1')) ~ '^HH-', 'HH- reference');
select tests.remember('a2', (select application_id from ops.fn_apply(tests.id('cohort'), 'Bisi Ade', 'bisi16@example.test', null, '[{"id":"why","value":"Leadership."},{"id":"track","value":"Career"}]', gen_random_uuid())));
select tests.reset_role();

-- Review: other business denied; manager moves through the states.
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select ops.fn_application_transition(%L, ''accepted'')', tests.id('a1')), '42501', 'FORBIDDEN', 'denied: another business cannot decide');
select is((select count(*)::int from ops.applications), 0, 'denied: another business sees no applications');
select tests.reset_role();
select tests.act_as(tests.id('hh'), 'aal1');
select ops.fn_application_transition(tests.id('a1'), 'under_review');
select ops.fn_application_transition(tests.id('a1'), 'accepted', 'Strong fit');
select throws_ok(format('select ops.fn_application_transition(%L, ''accepted'')', tests.id('a2')), 'P0001', 'VALIDATION_FAILED', 'no accepting past capacity');
select ops.fn_application_transition(tests.id('a2'), 'waitlisted');
select throws_ok(format('select ops.fn_application_transition(%L, ''under_review'')', tests.id('a1')), 'P0001', 'INVALID_TRANSITION', 'accepted cannot go back to review');
select is((select full_name from crm.customers where id = (select customer_id from ops.applications where id = tests.id('a1'))), 'Ada Obi', 'reviewer reads the applicant name');
select tests.reset_role();
select is((select count(*)::int from audit.log where action = 'application.status_changed' and target_id = tests.id('a1')), 3, 'every status change is audited');

-- Approval and payment are separate (HHV-004): billing is a system step, fee from the cohort.
select is((select invoice_id from ops.applications where id = tests.id('a1')), null, 'accepted, awaiting payment: no invoice until billed');
select tests.act_as_service();
select tests.remember('inv', ops.fn_bill_application(tests.id('a1')));
select is(ops.fn_bill_application(tests.id('a1')), tests.id('inv'), 'billing twice returns the same invoice');
select is((select amount_kobo from fin.invoices where id = tests.id('inv')), 2500000::bigint, 'invoice amount is the cohort fee');
select is(ops.fn_bill_application(tests.id('a2')), null, 'waitlisted people are not billed');
select tests.reset_role();
select tests.act_as(tests.id('hh'), 'aal1');
select throws_ok('select ops.fn_bill_application(gen_random_uuid())', '42501', null, 'denied: staff cannot bill directly');
select tests.reset_role();

-- Mentor matching (HHV-005).
select tests.act_as(tests.id('hh'), 'aal1');
select tests.remember('m1', ops.fn_save_mentor(null, tests.unit('herhaven'), 'Mentor One', 'Retail', true));
select tests.remember('m2', ops.fn_save_mentor(null, tests.unit('herhaven'), 'Mentor Two', 'Finance', true));
select throws_ok(format('select ops.fn_match_mentor(%L, %L, %L)', tests.id('a1'), tests.id('m1'), 'short'), 'P0001', 'VALIDATION_FAILED', 'a match needs a reason');
select throws_ok(format('select ops.fn_match_mentor(%L, %L, %L)', tests.id('a2'), tests.id('m1'), 'Same industry and city'), 'P0001', 'VALIDATION_FAILED', 'only accepted people are matched');
select ops.fn_match_mentor(tests.id('a1'), tests.id('m1'), 'Same industry and city');
select ops.fn_match_mentor(tests.id('a1'), tests.id('m2'), 'Better fit after first call');
select is((select count(*)::int from ops.mentor_matches where application_id = tests.id('a1') and ended_at is null), 1, 'one active match; the earlier one is kept as history');
select tests.reset_role();

-- Applicant withdraws; the unpaid invoice is voided by the system step.
insert into auth.users (email, email_confirmed_at) values ('ada16@example.test', now()) returning tests.remember('ada', id);
select tests.act_as(tests.id('ada'), 'aal1');
select crm.fn_claim_my_records();
select is((crm.fn_my_portal() -> 'applications' -> 0 ->> 'status'), 'accepted', 'portal shows the application');
select ops.fn_withdraw_my_application((select reference from ops.applications where id = tests.id('a1')));
select tests.reset_role();
select tests.act_as_service();
select is(ops.fn_void_withdrawn_invoices(), 1, 'withdrawn place: invoice voided');
select tests.reset_role();
select is((select status::text from fin.invoices where id = tests.id('inv')), 'void', 'invoice is void');
select is((select count(*)::int from core.domain_events where type like 'herhaven.%' and (payload ? 'answers' or payload ? 'email')), 0, 'events carry ids only');

select * from finish();
rollback;
