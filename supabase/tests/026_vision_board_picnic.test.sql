begin;
select plan(11);

-- Seeded from the flyer through the admin functions (D-065).
select is((select status::text from evt.events where slug = 'vision-board-picnic'), 'published', 'the picnic is published');
select is((select u.slug from evt.events e join core.business_units u on u.id = e.business_unit_id where e.slug = 'vision-board-picnic'),
  'conference', 'it belongs to the HerHaven events business');
select is((select price_kobo from evt.ticket_types t join evt.events e on e.id = t.event_id where e.slug = 'vision-board-picnic'),
  1500000::bigint, 'registration is 15,000 naira, held in kobo');
select ok(exists (select 1 from evt.event_status_history h join evt.events e on e.id = h.event_id
  where e.slug = 'vision-board-picnic' and h.to_status = 'published'), 'publishing went through the transition and left history');
select ok(exists (select 1 from core.domain_events where type = 'events.event.published'
  and aggregate_id = (select id from evt.events where slug = 'vision-board-picnic')), 'publishing emitted a domain event');
select is(fin.accounts_for_unit((select id from core.business_units where slug = 'conference')),
  '[{"bank": "Ecobank", "name": "ThelmaSays Productions", "number": "2310093425"}]'::jsonb,
  'invoices for HerHaven events show the ThelmaSays Productions Ecobank account');

-- Allowed: anyone can read the public event, with its price from the database.
select tests.act_as_anon();
select is((evt.fn_public_event('vision-board-picnic') -> 'ticket_types' -> 0 ->> 'price_kobo'), '1500000', 'anon reads the public price');
select is((evt.fn_public_event('vision-board-picnic') ->> 'starts_at')::timestamptz, '2027-01-09 00:00:00+01'::timestamptz,
  'start saved at Lagos midnight, shown as time to be announced');

-- Denied: visitors cannot read bank account rows, change the event or its price.
select throws_ok('select count(*) from fin.bank_accounts', '42501', null, 'anon cannot read bank account rows');
select throws_ok($$update evt.ticket_types set price_kobo = 100 where name = 'Registration'$$, '42501', null, 'anon cannot change the price');
select tests.reset_role();

select set_config('tests.picnic', (select id::text from evt.events where slug = 'vision-board-picnic'), true);
select tests.act_as('11111111-1111-4111-8111-111111111111');
select throws_ok($$select evt.fn_event_transition(current_setting('tests.picnic')::uuid, 'cancelled')$$,
  '42501', 'FORBIDDEN', 'a signed-in non-staff user cannot cancel the picnic');
select tests.reset_role();

select * from finish();
rollback;
