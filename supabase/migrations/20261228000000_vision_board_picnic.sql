-- EVT-010 / D-065: HerHaven Vision Board Picnic, from the owner's published flyer.
-- Saturday 9 January 2027, Finger Park, Calabar. Registration NGN 15,000 (1,500,000 kobo) per person.
-- Payment: bank transfer to ThelmaSays Productions, Ecobank 2310093425, with a receipt reviewed by finance (D-034),
-- exactly as every other ticket (D-041). Seeded through the same functions the admin uses, so history, audit and
-- domain events are written as usual. Idempotent: a re-run, or an event or account already created by staff, is left alone.
--
-- Not on the flyer, so set in Admin > Events before launch (OPEN-QUESTIONS Q20):
--   start time: saved as 00:00 Lagos, which every public surface shows as "time to be announced";
--   capacity: 100 as a working limit.

do $$
declare
  v_unit uuid := (select id from core.business_units where slug = 'conference');
  v_event uuid;
begin
  if v_unit is null then
    return;
  end if;

  -- HerHaven events are paid into the ThelmaSays Productions account, as the flyer says.
  if not exists (select 1 from fin.bank_accounts where business_unit_id = v_unit and account_number = '2310093425') then
    perform fin.fn_save_bank_account(null, v_unit, 'Ecobank', 'ThelmaSays Productions', '2310093425', true);
  end if;

  if exists (select 1 from evt.events where slug = 'vision-board-picnic') then
    return;
  end if;

  v_event := evt.fn_save_event(
    null, v_unit, 'vision-board-picnic', 'Vision Board Picnic', 'A HerHaven day outdoors',
    'Spend a day at Finger Park with the HerHaven community, set your goals for 2027 and make a vision board to match. Registration is per person.',
    'Finger Park', 'Calabar, Cross River',
    '2027-01-09 00:00:00+01', '2027-01-09 23:59:00+01',
    null, null, 100,
    'One registration admits one person, named on the ticket. You can pass your ticket to someone else from its link until 48 hours before the day. Refunds follow our booking and refunds policy.'
  );

  perform evt.fn_save_ticket_type(
    null, v_event, 'Registration', 'One person, one name on the ticket', 1500000, 100,
    5, null, null, 'public', null, 0, true
  );

  perform evt.fn_event_transition(v_event, 'published');
end $$;
