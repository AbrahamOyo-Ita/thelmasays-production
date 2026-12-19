begin;
select plan(34);

select tests.remember('owner', tests.create_user('o18@example.test', 'Owner'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.remember('em', tests.create_user('em18@example.test', 'Events Manager'));
select tests.grant_role(tests.id('em'), 'events_manager', 'conference');
select tests.remember('door', tests.create_user('door18@example.test', 'Door'));
select tests.grant_role(tests.id('door'), 'checkin_staff', 'conference');
select tests.remember('cc', tests.create_user('cc18@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('ev', evt.fn_save_event(null, tests.unit('conference'), 'fair-18', 'Vendor Fair', '', '', 'Hall', '', now() + interval '20 days', now() + interval '20 days 6 hours', null, null, 100, ''));
select tests.remember('tt', evt.fn_save_ticket_type(null, tests.id('ev'), 'Free entry', '', 0, 100, 4, null, null, 'public', null, 0, true));
select evt.fn_event_transition(tests.id('ev'), 'published');
select tests.remember('s1', evt.fn_save_vendor_slot(null, tests.id('ev'), 'A1', 'Corner, near the stage', true, 5000000, true));
select tests.remember('s2', evt.fn_save_vendor_slot(null, tests.id('ev'), 'A2', '', false, 0, true));
select throws_ok(format('select evt.fn_save_vendor_slot(null, %L, ''A1'', '''', false, 1, true)', tests.id('ev')), 'P0001', 'VALIDATION_FAILED', 'space names are unique per event');
select tests.reset_role();

-- Closed until the manager opens vendor applications.
select tests.act_as_service();
select throws_ok(format('select evt.fn_apply_vendor(%L, ''Ada'', ''ada18@example.test'', null, ''Ada Bakes'', ''food'', ''Cakes'', '''', false, ''[]'', gen_random_uuid())', tests.id('ev')),
  'P0002', 'NOT_FOUND', 'closed to vendors by default');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select evt.fn_set_vendors_open(%L, true)', tests.id('ev')), '42501', 'FORBIDDEN', 'denied: another business cannot open vendors');
select tests.reset_role();
select tests.act_as(tests.id('em'), 'aal1');
select evt.fn_set_vendors_open(tests.id('ev'), true);
select tests.reset_role();

select tests.act_as_anon();
select is((evt.fn_public_vendor_info('fair-18') ->> 'spaces_free')::int, 2, 'public sees free spaces, not who has them');
select throws_ok(format('select evt.fn_apply_vendor(%L, ''A'', ''a@b.c'', null, ''B'', ''food'', ''Cakes'', '''', false, ''[]'', gen_random_uuid())', tests.id('ev')), '42501', null, 'denied: anon cannot apply directly');
select throws_ok('select * from evt.vendor_applications', '42501', null, 'denied: anon cannot read applications');
select tests.reset_role();

select tests.act_as_service();
select throws_ok(format('select evt.fn_apply_vendor(%L, ''Ada'', ''ada18@example.test'', null, ''Ada Bakes'', ''food'', ''Cakes'', '''', false, %L, gen_random_uuid())', tests.id('ev'),
  '[{"path":"../../etc/passwd","label":"CAC"}]'), 'P0001', 'VALIDATION_FAILED', 'documents must be stored uploads');
select tests.remember('v1', (select application_id from evt.fn_apply_vendor(tests.id('ev'), 'Ada Obi', 'ada18@example.test', null, 'Ada Bakes', 'food', 'Cakes and pastries',
  '2 tables', true, '[{"path":"vendors/00000000-0000-4000-8000-000000000018/doc1.pdf","label":"CAC certificate"}]', '00000000-0000-4000-8000-000000018001')));
select is((select created from evt.fn_apply_vendor(tests.id('ev'), 'Ada Obi', 'ada18@example.test', null, 'x', 'food', 'xyz', '', false, '[]', '00000000-0000-4000-8000-000000018001')), false, 'same Idempotency-Key returns the same application');
select throws_ok(format('select evt.fn_apply_vendor(%L, ''Ada'', ''ADA18@example.test'', null, ''Ada Again'', ''food'', ''Cakes'', '''', false, ''[]'', gen_random_uuid())', tests.id('ev')),
  'P0001', 'DUPLICATE_APPLICATION', 'one live application per email');
select ok((select reference from evt.vendor_applications where id = tests.id('v1')) ~ '^VD-[2-9A-Z]{5}$', 'VD- reference');
select tests.remember('v2', (select application_id from evt.fn_apply_vendor(tests.id('ev'), 'Bisi', 'bisi18@example.test', null, 'Bisi Beads', 'crafts', 'Beads', '', false, '[]', gen_random_uuid())));
select tests.remember('v3', (select application_id from evt.fn_apply_vendor(tests.id('ev'), 'Chi', 'chi18@example.test', null, 'Chi Books', 'books', 'Novels', '', false, '[]', gen_random_uuid())));
select throws_ok(format('select evt.fn_vendor_transition(%L, ''confirmed'')', tests.id('v1')), 'P0001', 'INVALID_TRANSITION', 'cannot skip to confirmed');
select tests.reset_role();

-- Denied: door staff and other businesses.
select tests.act_as(tests.id('door'), 'aal1');
select is((select count(*)::int from evt.vendor_applications), 0, 'denied: door staff see no vendor applications');
select throws_ok(format('select evt.fn_decide_vendor(%L, ''approved'', %L)', tests.id('v1'), tests.id('s1')), '42501', 'FORBIDDEN', 'denied: door staff cannot approve');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format('select evt.fn_decide_vendor(%L, ''rejected'', null, ''no'')', tests.id('v1')), '42501', 'FORBIDDEN', 'denied: another business cannot decide');
select tests.reset_role();

-- Decisions.
select tests.act_as(tests.id('em'), 'aal1');
select throws_ok(format('select evt.fn_decide_vendor(%L, ''approved'')', tests.id('v1')), 'P0001', 'VALIDATION_FAILED', 'approval needs a space');
select evt.fn_decide_vendor(tests.id('v1'), 'approved', tests.id('s1'));
select throws_ok(format('select evt.fn_decide_vendor(%L, ''approved'', %L)', tests.id('v2'), tests.id('s1')), 'P0001', 'VALIDATION_FAILED', 'a space holds one vendor');
select throws_ok(format('select evt.fn_decide_vendor(%L, ''rejected'')', tests.id('v3')), 'P0001', 'VALIDATION_FAILED', 'rejection needs a reason');
select evt.fn_decide_vendor(tests.id('v3'), 'rejected', null, 'Too many book stalls');
select evt.fn_decide_vendor(tests.id('v2'), 'approved', tests.id('s2'));
select throws_ok(format('select evt.fn_decide_vendor(%L, ''confirmed'')', tests.id('v2')), 'P0001', 'VALIDATION_FAILED', 'staff cannot mark paid');
select tests.reset_role();

-- Billing: fee from the space, 72 hours; free space confirms at once.
select tests.act_as_service();
select ok(evt.fn_bill_vendor(tests.id('v1')) is not null, 'paid space is billed');
select is((select i.amount_kobo from fin.invoices i join evt.vendor_applications a on a.invoice_id = i.id where a.id = tests.id('v1')), 5000000::bigint, 'invoice uses the space fee');
select ok((select pay_by between now() + interval '71 hours' and now() + interval '73 hours' from evt.vendor_applications where id = tests.id('v1')), '72 hour pay window');
select is(evt.fn_bill_vendor(tests.id('v2')), null, 'free space has no invoice');
select is((select status::text from evt.vendor_applications where id = tests.id('v2')), 'confirmed', 'free space confirms at once');
select tests.reset_role();

-- Paying confirms; assigning finishes the flow.
select tests.act_as_service();
select fin.fn_submit_bank_transfer((select invoice_id from evt.vendor_applications where id = tests.id('v1')),
  'receipts/' || (select invoice_id from evt.vendor_applications where id = tests.id('v1')) || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 1000, 5000000, current_date, null, gen_random_uuid());
select tests.reset_role();
-- The receipt is under review, so the expired window does not release the space.
update evt.vendor_applications set pay_by = now() - interval '1 minute' where id = tests.id('v1');
select tests.act_as_service();
select is((select count(*)::int from evt.fn_sweep_vendors() where outcome = 'released'), 0, 'a receipt under review keeps the space');
select tests.reset_role();
select tests.act_as(tests.id('owner'), 'aal2');
select fin.fn_approve_bank_transfer((select id from fin.bank_transfers where invoice_id = (select invoice_id from evt.vendor_applications where id = tests.id('v1'))), 5000000, current_date);
select tests.reset_role();
select is((select status::text from evt.vendor_applications where id = tests.id('v1')), 'confirmed', 'payment confirms the vendor');
select tests.act_as(tests.id('em'), 'aal1');
select evt.fn_decide_vendor(tests.id('v1'), 'space_assigned');
select is((select status::text || '/' || (select name from evt.vendor_slots where id = slot_id) from evt.vendor_applications where id = tests.id('v1')), 'space_assigned/A1', 'space assigned');
select tests.reset_role();

-- An unpaid approval releases its space after 72 hours, and its invoice is voided.
select tests.act_as(tests.id('em'), 'aal1');
select tests.remember('s3', evt.fn_save_vendor_slot(null, tests.id('ev'), 'B1', '', false, 3000000, true));
select tests.reset_role();
select tests.act_as_service();
select tests.remember('v4', (select application_id from evt.fn_apply_vendor(tests.id('ev'), 'Dayo', 'dayo18@example.test', null, 'Dayo Prints', 'fashion', 'T-shirts', '', false, '[]', gen_random_uuid())));
select tests.reset_role();
select tests.act_as(tests.id('em'), 'aal1');
select evt.fn_decide_vendor(tests.id('v4'), 'approved', tests.id('s3'));
select tests.reset_role();
select tests.act_as_service();
select evt.fn_bill_vendor(tests.id('v4'));
select tests.reset_role();
update evt.vendor_applications set pay_by = now() - interval '1 minute' where id = tests.id('v4');
select tests.act_as_service();
select is((select count(*)::int from evt.fn_sweep_vendors() where outcome = 'released'), 1, 'unpaid approval released');
select tests.reset_role();
select is((select status::text || '/' || coalesce(slot_id::text, 'none') from evt.vendor_applications where id = tests.id('v4')), 'cancelled/none', 'space freed');
select is((select i.status::text from fin.invoices i join evt.vendor_applications a on a.invoice_id = i.id where a.id = tests.id('v4')), 'void', 'invoice voided');

-- Portal: the vendor sees their application.
select tests.remember('ada', tests.create_user('ada18@example.test', 'Ada Obi'));
select tests.act_as(tests.id('ada'));
select is((select jsonb_array_length(crm.fn_my_vendor_applications())), 1, 'vendor sees their own application');
select tests.reset_role();

-- EVT-009: transfer by the ticket holder until 48 hours before the start; the old code stops working.
select tests.act_as_service();
select tests.remember('o', (select order_id from evt.fn_reserve_tickets(tests.id('ev'), 'Eka', 'eka18@example.test', null,
  format('[{"ticket_type_id":"%s","attendees":[{"name":"Eka Bassey"}]}]', tests.id('tt'))::jsonb, null, null, gen_random_uuid())));
select evt.fn_set_ticket_token(id, sha256(convert_to('old-18', 'UTF8'))) from evt.tickets where order_id = tests.id('o');
select throws_ok('select evt.fn_transfer_ticket(sha256(convert_to(''old-18'', ''UTF8'')), ''Fola'', ''not-an-email'', sha256(convert_to(''new-18'', ''UTF8'')))', 'P0001', 'VALIDATION_FAILED', 'transfer needs an email');
select evt.fn_transfer_ticket(sha256(convert_to('old-18', 'UTF8')), 'Fola Ade', 'fola18@example.test', sha256(convert_to('new-18', 'UTF8')));
select is((evt.fn_ticket_by_token(sha256(convert_to('new-18', 'UTF8'))) ->> 'attendee'), 'Fola Ade', 'new holder on the new code');
select is(evt.fn_ticket_by_token(sha256(convert_to('old-18', 'UTF8'))), null, 'old code no longer works');
select tests.reset_role();
update evt.events set starts_at = now() + interval '40 hours', ends_at = now() + interval '46 hours' where id = tests.id('ev');
select tests.act_as_service();
select throws_ok('select evt.fn_transfer_ticket(sha256(convert_to(''new-18'', ''UTF8'')), ''Gbenga'', ''g18@example.test'', sha256(convert_to(''newer-18'', ''UTF8'')))', 'P0001', 'VALIDATION_FAILED', 'no transfers inside 48 hours');
select tests.reset_role();

select * from finish();
rollback;
