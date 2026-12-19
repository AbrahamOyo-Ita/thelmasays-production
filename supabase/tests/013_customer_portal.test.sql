begin;
select plan(17);

-- Guest records made with ada13@example.test: an enquiry and an invoice; another person's enquiry.
select tests.act_as_service();
select tests.remember('cust', (select customer_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Ada Guest', 'ada13@example.test', null)));
select tests.remember('cust2', (select customer_id from crm.fn_intake_enquiry('coaching', 'one_to_one', 'web_form', 'Ada Again', 'ADA13@example.test', null)));
select tests.remember('other', (select customer_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Ada Guest', 'someone13@example.test', null)));
select tests.remember('order', fin.fn_create_order(tests.unit('crystal-clean'), tests.id('cust'), 'Office clean deposit', 'booking', gen_random_uuid()));
select tests.remember('inv', fin.fn_issue_invoice(tests.id('order'), 'deposit', 3000000));
select tests.remember('order_o', fin.fn_create_order(tests.unit('crystal-clean'), tests.id('other'), 'Other deposit', 'booking', gen_random_uuid()));
select tests.remember('inv_o', fin.fn_issue_invoice(tests.id('order_o'), 'deposit', 1000000));
select tests.reset_role();

-- An account whose email is not confirmed sees and claims nothing.
insert into auth.users (email, raw_user_meta_data) values ('ada13@example.test', '{"full_name":"Ada"}') returning tests.remember('unverified', id);
select tests.act_as(tests.id('unverified'));
select throws_ok('select crm.fn_claim_my_records()', '42501', 'FORBIDDEN', 'denied: unconfirmed email never claims');
select throws_ok('select crm.fn_my_portal()', '42501', 'FORBIDDEN', 'denied: unconfirmed email sees no portal');
select tests.reset_role();
delete from auth.users where id = tests.id('unverified');

-- A different person with the same name and no matching email gets nothing.
select tests.remember('namesake', tests.create_user('namesake13@example.test', 'Ada Guest'));
select tests.act_as(tests.id('namesake'));
select is((crm.fn_claim_my_records() ->> 'claimed')::boolean, false, 'a name match never claims');
select is(jsonb_array_length(crm.fn_my_portal() -> 'enquiries'), 0, 'namesake sees no enquiries');
select throws_ok(format('select fin.fn_my_invoice_link(%L, %L)', tests.id('inv'), '\x' || repeat('ab', 32)), 'P0002', 'NOT_FOUND', 'denied: cannot get a pay link for someone else''s invoice');
select tests.reset_role();

-- The owner of the email confirms and claims.
select tests.remember('ada', tests.create_user('ada13@example.test', 'Ada'));
select tests.act_as(tests.id('ada'));
select is((crm.fn_claim_my_records() ->> 'claimed')::boolean, true, 'verified email claims');
select is((crm.fn_claim_my_records() ->> 'claimed')::boolean, false, 'claiming twice changes nothing');
select is(jsonb_array_length(crm.fn_my_portal() -> 'enquiries'), 2, 'both guest enquiries with that email show');
select is(jsonb_array_length(crm.fn_my_portal() -> 'invoices'), 1, 'only her invoice shows');
select is(crm.fn_my_portal() -> 'invoices' -> 0 ->> 'outstanding_kobo', '3000000', 'with what is owed');
select ok(crm.fn_my_portal()::text not like '%someone13%', 'nothing from the other customer');
select ok(fin.fn_my_invoice_link(tests.id('inv'), decode(repeat('cd', 32), 'hex')) ~ '^INV-', 'pay link for her own invoice');
select throws_ok(format('select fin.fn_my_invoice_link(%L, %L::bytea)', tests.id('inv_o'), '\x' || repeat('ef', 32)), 'P0002', 'NOT_FOUND', 'denied: not for another customer''s invoice');
select tests.reset_role();
select is((select user_id from crm.customers where id = tests.id('cust')), tests.id('ada'), 'oldest guest record linked to the account');
select is((select count(*)::int from audit.log where action = 'customer.claimed' and target_id = tests.id('cust')), 1, 'claim audited');

select is((select payload ->> 'customer_id' from core.domain_events where type = 'invoice.issued' and aggregate_id = tests.id('inv')), tests.id('cust')::text, 'invoice.issued names the customer so the alert can reach them');

select tests.act_as_anon();
select throws_ok('select crm.fn_my_portal()', '42501', null, 'denied: anon has no portal');
select tests.reset_role();

select * from finish();
rollback;
