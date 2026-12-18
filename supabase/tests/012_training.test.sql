begin;
select plan(37);

-- Staff
select tests.remember('owner', tests.create_user('o12@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('mgr', tests.create_user('m12@example.test', 'Training Manager'));
select tests.grant_role(tests.id('mgr'), 'unit_manager', 'training');
select tests.remember('mgr_cc', tests.create_user('mc12@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('mgr_cc'), 'unit_manager', 'crystal-clean');
select tests.remember('trainer', tests.create_user('t12@example.test', 'Trainer'));
select tests.grant_role(tests.id('trainer'), 'trainer', 'training');

-- Denied: managers of another business and anon cannot create programmes.
select tests.act_as(tests.id('mgr_cc'), 'aal1');
select throws_ok(format('select ops.fn_save_programme(null, %L, %L, %L, %L)', tests.unit('training'), 'hr-basics', 'HR Basics', ''),
  '42501', 'FORBIDDEN', 'denied: another business cannot create a programme');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from ops.cohorts', '42501', null, 'denied: anon cannot read cohort tables');
select throws_ok(format('select ops.fn_register_for_cohort(%L, %L, %L, null, gen_random_uuid())', gen_random_uuid(), 'A', 'a@b.c'), '42501', null, 'denied: anon cannot register directly');
select tests.reset_role();

-- Allowed: the training manager sets up a paid cohort of 2 and a free cohort of 1.
select tests.act_as(tests.id('mgr'), 'aal1');
select tests.remember('prog', ops.fn_save_programme(null, tests.unit('training'), 'hr-basics', 'HR Basics', 'Practical HR for small teams.'));
select tests.remember('paid', ops.fn_save_cohort(null, tests.id('prog'), 'January 2027', current_date + 20, current_date + 50, 'Saturdays, 10:00 AM', 'Calabar', 2, 5000000, null));
select tests.remember('free', ops.fn_save_cohort(null, tests.id('prog'), 'Free taster', current_date + 10, current_date + 10, '', 'Online', 1, 0, null));
select throws_ok(format('select ops.fn_cohort_transition(%L, ''open'')', tests.id('paid')), 'P0001', 'VALIDATION_FAILED', 'cannot open before the programme is published');
select ops.fn_programme_transition(tests.id('prog'), 'published');
select ops.fn_cohort_transition(tests.id('paid'), 'open');
select ops.fn_cohort_transition(tests.id('free'), 'open');
select tests.reset_role();
select is((select count(*)::int from ops.cohort_status_history where cohort_id = tests.id('paid')), 2, 'cohort history: draft then open');

select tests.act_as_anon();
select is((select seats_left from ops.fn_public_cohorts() where cohort_id = tests.id('paid')), 2, 'public sees 2 seats left');
select tests.reset_role();

-- Registration as the server (the public form). Paid cohort: a 30 minute hold and an invoice for the fee.
select tests.act_as_service();
select tests.remember('r1', (select registration_id from ops.fn_register_for_cohort(tests.id('paid'), 'Ada One', 'ada@example.test', null, '00000000-0000-4000-8000-000000000c01')));
select is((select status::text from ops.registrations where id = tests.id('r1')), 'held', 'paid cohort: seat held');
select ok((select hold_expires_at between now() + interval '29 minutes' and now() + interval '31 minutes' from ops.registrations where id = tests.id('r1')), 'held for 30 minutes');
select is((select b.total_kobo from fin.invoice_balance b join ops.registrations r on r.invoice_id = b.invoice_id where r.id = tests.id('r1')), 5000000::bigint, 'invoice is the cohort fee, read from the cohort');
select is((select created from ops.fn_register_for_cohort(tests.id('paid'), 'Ada One', 'ada@example.test', null, '00000000-0000-4000-8000-000000000c01')), false, 'same key returns the same registration');
select throws_ok(format('select ops.fn_register_for_cohort(%L, %L, %L, null, gen_random_uuid())', tests.id('paid'), 'Ada Again', 'ADA@example.test'),
  'P0001', 'DUPLICATE_APPLICATION', 'same email cannot take a second seat');
select tests.remember('r2', (select registration_id from ops.fn_register_for_cohort(tests.id('paid'), 'Bola Two', 'bola@example.test', null, gen_random_uuid())));
select tests.remember('r3', (select registration_id from ops.fn_register_for_cohort(tests.id('paid'), 'Chi Three', 'chi@example.test', null, gen_random_uuid())));
select is((select status::text from ops.registrations where id = tests.id('r3')), 'waitlisted', 'third person goes on the waitlist');
select is((select invoice_id from ops.registrations where id = tests.id('r3')), null, 'no invoice for the waitlist');
select is(ops.seats_taken(tests.id('paid')), 2, 'never more seats than capacity');

-- Free cohort confirms at once.
select tests.remember('f1', (select registration_id from ops.fn_register_for_cohort(tests.id('free'), 'Dami Free', 'dami@example.test', null, gen_random_uuid())));
select is((select status::text from ops.registrations where id = tests.id('f1')), 'confirmed', 'free cohort confirms at once');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('f1') and type = 'training.registration.confirmed'), 1, 'confirmed event');

-- Receipt uploaded: the seat stays while staff check the bank.
select fin.fn_submit_bank_transfer((select invoice_id from ops.registrations where id = tests.id('r1')),
  'receipts/' || (select invoice_id from ops.registrations where id = tests.id('r1')) || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, 5000000, current_date, null, gen_random_uuid());
select is((select status::text || coalesce(hold_expires_at::text, '') from ops.registrations where id = tests.id('r1')), 'awaiting_review', 'receipt keeps the seat with no expiry');
select tests.reset_role();

-- Staff approve the transfer: the database confirms the seat in the same transaction.
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_approve_bank_transfer((select id from fin.bank_transfers where invoice_id = (select invoice_id from ops.registrations where id = tests.id('r1'))), 5000000, current_date);
select tests.reset_role();
select is((select status::text from ops.registrations where id = tests.id('r1')), 'confirmed', 'full payment confirms the seat');

-- A part payment does not confirm.
select tests.act_as_service();
select fin.fn_submit_bank_transfer((select invoice_id from ops.registrations where id = tests.id('r2')),
  'receipts/' || (select invoice_id from ops.registrations where id = tests.id('r2')) || '/' || gen_random_uuid() || '.png', 'image/png', 1000, null, null, null, gen_random_uuid());
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_approve_bank_transfer((select id from fin.bank_transfers where invoice_id = (select invoice_id from ops.registrations where id = tests.id('r2'))), 2000000, current_date);
select tests.reset_role();
select is((select status::text from ops.registrations where id = tests.id('r2')), 'awaiting_review', 'part payment keeps the hold but does not confirm');

-- Staff cancel r2: the seat frees, the sweep offers it to the waitlist for 24 hours with its own invoice.
select tests.act_as(tests.id('trainer'), 'aal1');
select throws_ok(format('select ops.fn_cancel_registration(%L, %L)', tests.id('r2'), 'No longer coming'), '42501', 'FORBIDDEN', 'denied: trainers cannot cancel');
select ok((select count(*) from ops.registrations where cohort_id = tests.id('paid')) = 3, 'allowed: trainers can read the class list');
select is((select full_name from crm.customers where id = (select customer_id from ops.registrations where id = tests.id('r3'))), 'Chi Three', 'allowed: trainers see registrant names');
select tests.reset_role();
select tests.act_as(tests.id('mgr'), 'aal1');
select ops.fn_cancel_registration(tests.id('r2'), 'No longer coming');
select throws_ok(format('select ops.fn_save_cohort(%L, %L, %L, current_date + 20, current_date + 50, '''', '''', 0, 5000000, null)', tests.id('paid'), tests.id('prog'), 'January 2027'),
  'P0001', 'VALIDATION_FAILED', 'capacity cannot go below seats already taken');
select tests.reset_role();
select tests.act_as_service();
select is((select outcome from ops.fn_sweep_registrations() where registration_id = tests.id('r3')), 'offered', 'sweep offers the freed seat');
select tests.reset_role();
select ok((select status = 'offered' and hold_expires_at > now() + interval '23 hours' and invoice_id is not null from ops.registrations where id = tests.id('r3')), 'offer lasts 24 hours with an invoice');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('r3') and type = 'training.registration.offered'), 1, 'offered event for the customer');

-- An offer that runs out expires; paying afterwards when the seat is gone alerts staff instead of overselling.
update ops.registrations set hold_expires_at = now() - interval '1 minute' where id = tests.id('r3');
select tests.act_as_service();
select is((select outcome from ops.fn_sweep_registrations() where registration_id = tests.id('r3')), 'expired', 'expired offers are swept');
select tests.remember('r4', (select registration_id from ops.fn_register_for_cohort(tests.id('paid'), 'Efe Four', 'efe@example.test', null, gen_random_uuid())));
select fin.fn_submit_bank_transfer((select invoice_id from ops.registrations where id = tests.id('r3')),
  'receipts/' || (select invoice_id from ops.registrations where id = tests.id('r3')) || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, null, null, null, gen_random_uuid());
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_approve_bank_transfer((select id from fin.bank_transfers where invoice_id = (select invoice_id from ops.registrations where id = tests.id('r3'))), 5000000, current_date);
select tests.reset_role();
select is((select status::text from ops.registrations where id = tests.id('r3')), 'expired', 'late payment with no seat does not oversell');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('r3') and type = 'training.registration.paid_without_seat'), 1, 'staff are alerted to decide');
select is(ops.seats_taken(tests.id('paid')), 2, 'still exactly 2 seats taken');

-- A declined receipt gives 24 hours to try again.
select tests.act_as_service();
select tests.remember('fin_t', (select transfer_id from fin.fn_submit_bank_transfer((select invoice_id from ops.registrations where id = tests.id('r4')),
  'receipts/' || (select invoice_id from ops.registrations where id = tests.id('r4')) || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, null, null, null, gen_random_uuid())));
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_reject_bank_transfer(tests.id('fin_t'), 'Not in our account');
select tests.reset_role();
select ok((select status = 'held' and hold_expires_at > now() + interval '23 hours' from ops.registrations where id = tests.id('r4')), 'declined receipt: held 24 hours to retry');
select is((select count(*)::int from ops.registration_status_history where registration_id = tests.id('r4')), 3, 'history: held, awaiting review, held');

-- RLS: other businesses see nothing; customers see their own.
select tests.act_as(tests.id('mgr_cc'), 'aal1');
select is((select count(*)::int from ops.registrations), 0, 'denied: another business sees no registrations');
select is((select count(*)::int from ops.cohorts), 0, 'denied: another business sees no cohorts');
select is((select count(*)::int from crm.customers where id = (select customer_id from ops.registrations where id = tests.id('r1'))), 0, 'denied: another business cannot read registrants');
select tests.reset_role();
select tests.remember('ada_user', tests.create_user('ada@example.test', 'Ada'));
update crm.customers set user_id = tests.id('ada_user') where id = (select customer_id from ops.registrations where id = tests.id('r1'));
select tests.act_as(tests.id('ada_user'), 'aal1');
select is((select count(*)::int from ops.registrations), 1, 'allowed: a customer sees only their own registration');
select tests.reset_role();

-- Notification rule reaches the training manager.
select ntf.fn_route_event((select id from core.domain_events where aggregate_id = tests.id('r2') and type = 'training.registration.created'));
select is((select title from ntf.notifications n join core.domain_events e on e.id = n.event_id where e.aggregate_id = tests.id('r2') and n.recipient_id = tests.id('mgr')),
  'New registration. Training.', 'training manager is alerted with no name');

select * from finish();
rollback;
