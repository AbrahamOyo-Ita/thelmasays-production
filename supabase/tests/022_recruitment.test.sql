begin;
select plan(28);

select tests.remember('mgr', tests.create_user('mgr22@example.test', 'Recruitment Manager'));
select tests.grant_role(tests.id('mgr'), 'recruitment_manager', 'recruitment');
select tests.remember('rc', tests.create_user('rc22@example.test', 'Recruiter'));
select tests.grant_role(tests.id('rc'), 'recruiter', 'recruitment');
select tests.remember('cc', tests.create_user('cc22@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');
select tests.remember('emp', tests.create_user('hr@acme22.test', 'Employer HR'));
select tests.remember('cand', tests.create_user('ada22@example.test', 'Ada Candidate'));
select tests.remember('other', tests.create_user('bisi22@example.test', 'Bisi Other'));

-- Employer signs up (service), manager verifies.
select tests.act_as_service();
select is((select created from rec.fn_register_employer('Acme Ltd', 'Hauwa HR', 'HR@acme22.test', null, 'Retail', 'Calabar', null, gen_random_uuid())), true, 'employer registers');
select is((select reference from rec.fn_register_employer('Acme Again', 'X Y', 'hr@acme22.test', null, '', '', null, gen_random_uuid())), null, 'a known email gets no second record and no reference');
select tests.reset_role();
select tests.remember('e', (select id from rec.employers where email = 'hr@acme22.test'));
select tests.act_as(tests.id('rc'), 'aal2');
select throws_ok(format('select rec.fn_employer_transition(%L, ''verified'')', tests.id('e')), '42501', null, 'denied: a recruiter cannot verify employers');
select tests.reset_role();
select tests.act_as(tests.id('mgr'), 'aal2');
select lives_ok(format('select rec.fn_employer_transition(%L, ''verified'')', tests.id('e')), 'manager verifies');

-- Vacancy: recruiter drafts; only a manager publishes.
select tests.reset_role();
select tests.act_as(tests.id('rc'), 'aal1');
select tests.remember('v', rec.fn_save_vacancy(null, tests.id('e'), 'store-manager-22', 'Store manager', 'Calabar', 'on_site', 'full_time', 25000000, 40000000, 'month',
  'Lead a busy retail floor of twelve people.', repeat('You will run the store day to day. ', 5), null, true, false));
select throws_ok(format('select rec.fn_vacancy_transition(%L, ''published'')', tests.id('v')), '42501', null, 'denied: a recruiter cannot publish');
select tests.reset_role();
select tests.act_as(tests.id('mgr'), 'aal1');
select lives_ok(format('select rec.fn_vacancy_transition(%L, ''published'')', tests.id('v')), 'manager publishes');
select tests.reset_role();

-- Public reads: no employer contact details.
select tests.act_as_anon();
select is((select count(*)::int from rec.fn_public_vacancies() where slug = 'store-manager-22'), 1, 'public lists it');
select is((select employer from rec.fn_public_vacancies() where slug = 'store-manager-22'), 'Acme Ltd', 'organisation shown when allowed');
select ok(not (rec.fn_public_vacancy('store-manager-22')::text ~* 'acme22|hauwa'), 'no employer email or contact on the public page');
select throws_ok('select count(*) from rec.vacancies', '42501', null, 'denied: anon cannot read the table');
select tests.reset_role();

-- Applying: one active application per candidate per vacancy; the CV is snapshotted.
select tests.act_as_service();
select tests.remember('a', (select application_id from rec.fn_apply(tests.id('v'), 'Ada Obi', 'ADA22@example.test', null, 'Calabar', 'I ran a pharmacy.',
  'cvs/0193f3a0-0000-7000-8000-000000000221.pdf', sha256('cv1'), 'application/pdf', 1000, 'v1', gen_random_uuid())));
select throws_ok(format($$select * from rec.fn_apply(%L, 'Ada Obi', 'ada22@example.test', null, '', '', 'cvs/0193f3a0-0000-7000-8000-000000000222.pdf', sha256('cv2'), 'application/pdf', 1000, 'v1', gen_random_uuid())$$, tests.id('v')),
  'P0001', null, 'second active application refused');
select tests.reset_role();
select is((select count(*)::int from rec.cv_files f join rec.candidates c on c.id = f.candidate_id where c.email = 'ada22@example.test'), 1, 'refused application keeps no new CV');
select is((select stage::text from rec.applications where id = tests.id('a')), 'submitted', 'application starts submitted');

-- Candidate data needs recruitment.candidate.read with two-step sign-in.
select tests.act_as(tests.id('rc'), 'aal1');
select is((select count(*)::int from rec.applications), 0, 'denied: without two-step sign-in the recruiter sees no applications');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal2');
select is((select count(*)::int from rec.candidates), 0, 'denied: other staff see no candidates');
select throws_ok(format('select rec.fn_cv_path(%L)', tests.id('a')), '42501', null, 'denied: other staff cannot open CVs');
select tests.reset_role();
select tests.act_as(tests.id('rc'), 'aal2');
select is((select count(*)::int from rec.applications where id = tests.id('a')), 1, 'recruiter with two-step sign-in sees the application');
select ok(rec.fn_cv_path(tests.id('a')) like 'cvs/%', 'recruiter opens the CV');

-- Rejection needs a reason (REC-209); shares need the share permission.
select throws_ok(format('select rec.fn_application_transition(%L, ''rejected'')', tests.id('a')), 'P0001', null, 'a rejection without a reason is refused');
select lives_ok(format('select rec.fn_application_transition(%L, ''shortlisted'')', tests.id('a')), 'recruiter shortlists');
select throws_ok(format('select rec.fn_share_candidate(%L, ''both'')', tests.id('a')), '42501', null, 'denied: a recruiter cannot share candidates');
select tests.reset_role();
select tests.act_as(tests.id('mgr'), 'aal2');
select tests.remember('s', rec.fn_share_candidate(tests.id('a'), 'both', 30));
select tests.reset_role();

-- The employer sees only what was shared with them; another person sees nothing.
select tests.act_as(tests.id('emp'), 'aal1');
select is(jsonb_array_length(rec.fn_my_employer() -> 'shared'), 1, 'employer sees the shared candidate');
select ok(rec.fn_shared_cv_path(tests.id('s')) like 'cvs/%', 'employer opens the shared CV');
select is((select count(*)::int from rec.candidates), 0, 'denied: employer cannot read the candidates table');
select tests.reset_role();
select tests.act_as(tests.id('other'), 'aal1');
select is(rec.fn_my_employer(), null, 'denied: a non-employer has no employer view');
select throws_ok(format('select rec.fn_shared_cv_path(%L)', tests.id('s')), 'P0002', null, 'denied: someone else cannot open the CV');
select tests.reset_role();

-- The candidate sees a mapped label, never the internal stage, and can withdraw.
select tests.act_as(tests.id('cand'), 'aal1');
select is(rec.fn_my_applications() -> 0 ->> 'label', 'Under review', 'candidate sees Under review for shortlisted');
select lives_ok(format('select rec.fn_withdraw_my_application(%L)', tests.id('a')), 'candidate withdraws');
select tests.reset_role();

select * from finish();
rollback;
