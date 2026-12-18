begin;
select plan(41);

select tests.remember('cc_mgr', tests.create_user('cc@example.test', 'CC Manager'));
select tests.remember('coach', tests.create_user('coach@example.test', 'Coach'));
select tests.remember('gm', tests.create_user('gm@example.test', 'GM'));
select tests.remember('field', tests.create_user('field@example.test', 'Field'));
select tests.remember('ada_user', tests.create_user('ada@example.test', 'Ada'));
select tests.remember('stranger', tests.create_user('stranger@example.test', 'Stranger'));
select tests.grant_role(tests.id('cc_mgr'), 'unit_manager', 'crystal-clean');
select tests.grant_role(tests.id('coach'), 'coach', 'coaching');
select tests.grant_role(tests.id('gm'), 'general_manager');
select tests.grant_role(tests.id('field'), 'field_staff', 'crystal-clean');

-- intake as the server (service role) for a public form
select tests.act_as_service();
select tests.remember('e1', (select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'deep_clean', 'web_form', 'Ada Obi',
  'Ada@Example.test', '+2348031234567', '{"bedrooms":3}', '{"utm_source":"instagram","utm_campaign":"dec","first_touch_channel":"social"}',
  '11111111-1111-4111-8111-111111111111')));
select tests.reset_role();

select ok((select reference ~ '^CC-[2-9A-Z]{5}$' from crm.enquiries where id = tests.id('e1')), 'reference uses the unit prefix');
select is((select status::text from crm.enquiries where id = tests.id('e1')), 'new', 'new enquiry starts as new');
select is((select email from crm.customers c join crm.enquiries e on e.customer_id = c.id where e.id = tests.id('e1')),
  'ada@example.test', 'email is stored lower case');
select ok((select due_at between now() + interval '119 minutes' and now() + interval '121 minutes' from crm.enquiries where id = tests.id('e1')),
  'due time comes from the unit SLA (120 minutes)');
select is((select utm_source || '/' || utm_campaign || '/' || first_touch_channel from crm.enquiries where id = tests.id('e1')),
  'instagram/dec/social', 'UTM and first-touch channel are captured');
select is((select count(*)::int from core.domain_events where type = 'enquiry.created' and aggregate_id = tests.id('e1')), 1,
  'enquiry.created is written in the same transaction');
select is((select count(*)::int from crm.enquiry_status_history where enquiry_id = tests.id('e1')), 1, 'history starts with new');

-- idempotency
select tests.act_as_service();
select is((select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'deep_clean', 'web_form', 'Ada Obi', 'ada@example.test',
  '+2348031234567', '{}', '{}', '11111111-1111-4111-8111-111111111111')), tests.id('e1'), 'same idempotency key returns the same enquiry');
select is((select created from crm.fn_intake_enquiry('crystal-clean', 'deep_clean', 'web_form', 'Ada Obi', 'ada@example.test',
  '+2348031234567', '{}', '{}', '11111111-1111-4111-8111-111111111111')), false, 'replay reports created = false');

-- FND-CRM-02: a second anonymous submission with the same email is NOT auto-linked; it goes to review
select tests.remember('e2', (select enquiry_id from crm.fn_intake_enquiry('coaching', 'one_to_one', 'web_form', 'Ada O',
  'ada@example.test', null, '{}', '{}', null)));
select tests.reset_role();
select isnt((select customer_id from crm.enquiries where id = tests.id('e2')), (select customer_id from crm.enquiries where id = tests.id('e1')),
  'unverified email never links to an existing customer');
select is((select count(*)::int from crm.duplicate_candidates where status = 'open' and reason = 'same_email'), 1,
  'possible duplicate goes to the merge review queue');
select throws_ok($$ select crm.fn_intake_enquiry('crystal-clean', 'x', 'web_form', 'No Contact', null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'email or phone is required');
select throws_ok($$ select crm.fn_intake_enquiry('nope', 'x', 'web_form', 'A', 'a@b.co', null) $$,
  'P0002', 'NOT_FOUND', 'unknown unit is rejected');

-- unit scoping (FND-AUTH-03 / RLS)
select tests.act_as(tests.id('cc_mgr'));
select is((select count(*)::int from crm.enquiries), 1, 'Crystal Clean manager sees only Crystal Clean enquiries');
select is((select count(*)::int from crm.customers), 1, 'and only customers with an enquiry in their unit');
select is((select count(*)::int from crm.enquiry_inbox), 1, 'inbox view respects RLS');
select throws_ok($$ update crm.enquiries set status = 'won' $$, '42501', null, 'denied: no direct status update');
select throws_ok($$ insert into crm.notes (business_unit_id, customer_id, body, author_id) values (tests.unit('crystal-clean'),
  core.uuid_v7(), 'x', auth.uid()) $$, '42501', null, 'denied: no direct note insert');
select throws_ok(format('select crm.fn_enquiry_transition(%L, ''in_progress'')', tests.id('e2')), '42501', 'FORBIDDEN',
  'denied: cannot move another unit''s enquiry');
select lives_ok(format('select crm.fn_enquiry_transition(%L, ''in_progress'')', tests.id('e1')), 'manager moves own unit enquiry');
select ok((select first_response_at is not null from crm.enquiries where id = tests.id('e1')), 'first response time is recorded');
select throws_ok(format('select crm.fn_enquiry_transition(%L, ''new'')', tests.id('e1')), 'P0001', 'INVALID_TRANSITION',
  'in progress cannot go back to new');
select throws_ok(format('select crm.fn_enquiry_transition(%L, ''lost'')', tests.id('e1')), 'P0001', 'VALIDATION_FAILED',
  'lost needs a reason');
select lives_ok(format('select crm.fn_add_note(%L, %L, ''Gate code is with security'', %L)',
  (select customer_id from crm.enquiries where id = tests.id('e1')), tests.unit('crystal-clean'), tests.id('e1')), 'manager adds a unit note');
select lives_ok(format('select crm.fn_assign_enquiry(%L, %L)', tests.id('e1'), tests.id('cc_mgr')), 'manager assigns to self');
select throws_ok(format('select crm.fn_assign_enquiry(%L, %L)', tests.id('e1'), tests.id('coach')), 'P0001', 'VALIDATION_FAILED',
  'cannot assign to staff from another unit');
select tests.reset_role();

-- FND-CRM-05: Coaching notes are invisible to Crystal Clean and vice versa
select tests.act_as(tests.id('coach'));
select lives_ok(format('select crm.fn_add_note(%L, %L, ''Private coaching context'')',
  (select customer_id from crm.enquiries where id = tests.id('e2')), tests.unit('coaching')), 'coach adds a coaching note');
select is((select count(*)::int from crm.notes), 1, 'coach sees only the coaching note');
select throws_ok(format('select crm.fn_add_note(%L, %L, ''x'')',
  (select customer_id from crm.enquiries where id = tests.id('e1')), tests.unit('crystal-clean')), '42501', 'FORBIDDEN',
  'denied: coach cannot write Crystal Clean notes');
select tests.reset_role();
select tests.act_as(tests.id('cc_mgr'));
select is((select count(*)::int from crm.notes where business_unit_id = tests.unit('coaching')), 0,
  'denied: Crystal Clean manager cannot read Coaching notes');
select tests.reset_role();
select tests.act_as(tests.id('field'));
select is((select count(*)::int from crm.enquiries), 0, 'denied: field staff cannot read enquiries');
select is((select count(*)::int from crm.notes), 0, 'denied: field staff cannot read notes');
select tests.reset_role();

-- won emits enquiry.won
select tests.act_as(tests.id('cc_mgr'));
select lives_ok(format('select crm.fn_enquiry_transition(%L, ''won'')', tests.id('e1')), 'manager marks won');
select tests.reset_role();
select is((select count(*)::int from core.domain_events where type = 'enquiry.won' and aggregate_id = tests.id('e1')), 1,
  'won emits enquiry.won for the unit module');
select is((select count(*)::int from core.domain_events where payload::text ilike '%ada%'), 0, 'no event payload contains the name or email');

-- customer portal: link by verified sign-in, then see own records only
select tests.act_as(tests.id('ada_user'));
select isnt(crm.fn_link_my_customer(), null, 'signed-in customer claims records with their verified email');
select is((select count(*)::int from crm.enquiries), 1, 'customer sees their own enquiry');
select is((select count(*)::int from crm.notes), 0, 'denied: customer never sees staff notes');
select tests.reset_role();
select tests.act_as(tests.id('stranger'));
select is((select count(*)::int from crm.enquiries) + (select count(*)::int from crm.customers), 0,
  'denied: another signed-in user sees nothing');
select tests.reset_role();

-- merge (FND-CRM-03)
select tests.act_as(tests.id('gm'));
select lives_ok(format('select crm.fn_merge_customers(%L, %L)', (select customer_id from crm.enquiries where id = tests.id('e1')),
  (select customer_id from crm.enquiries where id = tests.id('e2'))), 'general manager merges the duplicate');
select tests.reset_role();
select is((select count(distinct customer_id)::int from crm.enquiries where id in (tests.id('e1'), tests.id('e2'))), 1,
  'both enquiries now point at the kept customer');

select * from finish();
rollback;
