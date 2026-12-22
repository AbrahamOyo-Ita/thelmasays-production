begin;
select plan(29);

select tests.remember('mgr', tests.create_user('m15@example.test', 'Training Manager'));
select tests.grant_role(tests.id('mgr'), 'unit_manager', 'training');
select tests.remember('trainer', tests.create_user('t15@example.test', 'Trainer'));
select tests.grant_role(tests.id('trainer'), 'trainer', 'training');
select tests.remember('mgr_cc', tests.create_user('c15@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('mgr_cc'), 'unit_manager', 'crystal-clean');

-- A free cohort (moved to have started 10 days ago) with three confirmed people.
select tests.act_as(tests.id('mgr'), 'aal1');
select tests.remember('prog', ops.fn_save_programme(null, tests.unit('training'), 'leadership-15', 'Leadership Basics', ''));
select ops.fn_programme_transition(tests.id('prog'), 'published');
select tests.remember('cohort', ops.fn_save_cohort(null, tests.id('prog'), 'March', current_date + 1, current_date + 10, '', 'Calabar', 10, 0, null));
select ops.fn_cohort_transition(tests.id('cohort'), 'open');
select tests.reset_role();
select tests.act_as_service();
select tests.remember('a', (select registration_id from ops.fn_register_for_cohort(tests.id('cohort'), 'Ada Lovelace', 'a15@example.test', null, gen_random_uuid())));
select tests.remember('b', (select registration_id from ops.fn_register_for_cohort(tests.id('cohort'), 'Bisi Ade', 'b15@example.test', null, gen_random_uuid())));
select tests.remember('c', (select registration_id from ops.fn_register_for_cohort(tests.id('cohort'), 'Chi Obi', 'c15@example.test', null, gen_random_uuid())));
select tests.reset_role();
-- Fast-forward: the cohort began 10 days ago.
update ops.cohorts set starts_on = current_date - 10 where id = tests.id('cohort');
select tests.act_as(tests.id('mgr'), 'aal1');
select ops.fn_cohort_transition(tests.id('cohort'), 'running');
select ops.fn_set_completion_rule(tests.id('prog'), 75, false);
select tests.remember('s1', ops.fn_save_session(null, tests.id('cohort'), now() - interval '9 days', 'Week 1'));
select tests.remember('s2', ops.fn_save_session(null, tests.id('cohort'), now() - interval '2 days', 'Week 2'));
select tests.remember('s3', ops.fn_save_session(null, tests.id('cohort'), now() + interval '5 days', 'Week 3'));
select throws_ok(format('select ops.fn_save_session(null, %L, %L, %L)', tests.id('cohort'), now() + interval '60 days', 'Late'), 'P0001', 'VALIDATION_FAILED', 'sessions stay within cohort dates');
select tests.reset_role();

-- Denied: another business, anon; and nobody can mark a future session.
select tests.act_as(tests.id('mgr_cc'), 'aal1');
select throws_ok(format('select ops.fn_record_attendance(%L, %L)', tests.id('s1'), jsonb_build_array(jsonb_build_object('registration_id', tests.id('a'), 'mark', 'present'))), '42501', 'FORBIDDEN', 'denied: another business cannot take attendance');
select is((select count(*)::int from ops.cohort_sessions), 0, 'denied: another business sees no sessions');
select throws_ok(format('select ops.fn_approve_completion(%L)', tests.id('a')), '42501', 'FORBIDDEN', 'denied: another business cannot approve');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from ops.attendance', '42501', null, 'denied: anon cannot read attendance');
select throws_ok(format('select ops.fn_record_attendance(%L, %L)', tests.id('s1'), '[]'), '42501', null, 'denied: anon cannot take attendance');
select tests.reset_role();

-- Allowed: the trainer takes attendance on a phone.
select tests.act_as(tests.id('trainer'), 'aal1');
select is(ops.fn_record_attendance(tests.id('s1'), jsonb_build_array(
  jsonb_build_object('registration_id', tests.id('a'), 'mark', 'present'),
  jsonb_build_object('registration_id', tests.id('b'), 'mark', 'absent'),
  jsonb_build_object('registration_id', tests.id('c'), 'mark', 'late'))), 3, 'trainer marks session 1');
select is(ops.fn_record_attendance(tests.id('s2'), jsonb_build_array(
  jsonb_build_object('registration_id', tests.id('a'), 'mark', 'late'),
  jsonb_build_object('registration_id', tests.id('b'), 'mark', 'present'),
  jsonb_build_object('registration_id', tests.id('c'), 'mark', 'excused'))), 3, 'trainer marks session 2');
select is(ops.fn_record_attendance(tests.id('s2'), jsonb_build_array(jsonb_build_object('registration_id', tests.id('b'), 'mark', 'absent'))), 1, 'saving again corrects a mark');
select throws_ok(format('select ops.fn_record_attendance(%L, %L)', tests.id('s3'), jsonb_build_array(jsonb_build_object('registration_id', tests.id('a'), 'mark', 'present'))), 'P0001', 'VALIDATION_FAILED', 'a future session cannot be marked');
select throws_ok(format('select ops.fn_record_attendance(%L, %L)', tests.id('s1'), jsonb_build_array(jsonb_build_object('registration_id', gen_random_uuid(), 'mark', 'present'))), 'P0001', 'VALIDATION_FAILED', 'only people in this cohort');
select throws_ok(format('select ops.fn_approve_completion(%L)', tests.id('a')), '42501', 'FORBIDDEN', 'denied: a trainer cannot approve completion');
select tests.reset_role();

-- Completion rule: 75% of sessions held, excused does not count against.
select tests.act_as(tests.id('mgr'), 'aal1');
select results_eq(format('select pct, eligible from ops.fn_cohort_roster(%L) order by name', tests.id('cohort')),
  $$values (100, true), (0, false), (100, true)$$, 'Ada 2/2, Bisi 0/2, Chi 1/1 with one excused');
select is((select reason from ops.fn_cohort_roster(tests.id('cohort')) where registration_id = tests.id('b')), 'Attendance is 0%; the rule needs 75%.', 'reason says why not');

-- Approval issues a certificate with a random number.
select set_config('tests.cert_a', ops.fn_approve_completion(tests.id('a')), true);
select matches(current_setting('tests.cert_a'), '^TC-[2-9A-Z]{5}-[2-9A-Z]{5}$', 'certificate number is random and well formed');
select throws_ok(format('select ops.fn_approve_completion(%L)', tests.id('a')), 'P0001', 'VALIDATION_FAILED', 'one certificate per person');
select throws_ok(format('select ops.fn_approve_completion(%L)', tests.id('b')), 'P0001', 'VALIDATION_FAILED', 'below the rule needs a reason');
select ok(ops.fn_approve_completion(tests.id('b'), 'Missed sessions for a hospital stay, completed catch-up work') ~ '^TC-', 'staff may approve below the rule with a written reason');
select is((select override_reason is not null from ops.certificates where registration_id = tests.id('b')), true, 'the reason stays on the certificate');

-- Assessment flag.
select ops.fn_set_completion_rule(tests.id('prog'), 75, true);
select is((select eligible from ops.fn_cohort_roster(tests.id('cohort')) where registration_id = tests.id('c')), false, 'assessment required and not yet passed');
select ops.fn_record_assessment(tests.id('c'), true);
select is((select eligible from ops.fn_cohort_roster(tests.id('cohort')) where registration_id = tests.id('c')), true, 'passed assessment makes Chi eligible');
select tests.reset_role();

-- Public verify page.
select tests.act_as_anon();
select is(ops.fn_verify_certificate(lower(current_setting('tests.cert_a'))) ->> 'holder_name', 'Ada Lovelace', 'anyone can verify by number, any case');
select is(ops.fn_verify_certificate(current_setting('tests.cert_a')) ->> 'status', 'valid', 'shows it is valid');
select ok(ops.fn_verify_certificate(current_setting('tests.cert_a'))::text !~ 'a15@example', 'verify never shows contact details');
select is(ops.fn_verify_certificate('TC-22222-22222'), null, 'unknown number shows nothing');
select tests.reset_role();

-- Revoking.
select tests.act_as(tests.id('mgr'), 'aal1');
select throws_ok(format('select ops.fn_certificate_transition((select id from ops.certificates where number = %L), ''revoked'', ''no'')', current_setting('tests.cert_a')), 'P0001', 'VALIDATION_FAILED', 'revoking needs a reason');
select ops.fn_certificate_transition((select id from ops.certificates where number = current_setting('tests.cert_a')), 'revoked', 'Issued to the wrong person by mistake');
select tests.reset_role();
select is(ops.fn_verify_certificate(current_setting('tests.cert_a')) ->> 'status', 'revoked', 'verify shows revoked');
select is((select count(*)::int from audit.log where action = 'certificate.status_changed'), 3, 'issue and revoke are audited');
select is((select count(*)::int from core.domain_events where type = 'training.certificate.issued' and payload ? 'holder_name'), 0, 'events carry no names');

select * from finish();
rollback;
