# Open questions

Copied from PRD section 25, plus questions raised during build. Close an item by moving its answer to `docs/DECISIONS.md`.

## From PRD section 25

| # | Decision | Needed by | Blocks | Status |
| --- | --- | --- | --- | --- |
| D1 | Do all units run through one legal entity and one Paystack account? | Day 1 | Live payments | Open |
| D2 | Who owns Recruitment Academy: Productions, HerHaven or standalone? | Day 3 | Navigation, reporting | Open |
| D3 | Approved prices or deposit rules per R1 service | Day 8 | Fixed-price checkout. Quote flow works without it | Open |
| D4 | Crystal Clean service areas in Calabar and beyond | Day 8 | Out-of-area flag | Open. Staging uses a demo list of Calabar areas |
| D5 | Coaching session types, durations, fees and cancellation policy | Day 10 | Public coaching booking | Open |
| D6 | Who pays for recruitment: employers only, or candidates too? | Day 11 | Recruitment payments | Open |
| D7 | Candidate data retention period | Day 11 | Retention job | Open |
| D8 | Next HerHaven Conference date, venue, ticket types and prices | Day 16 | Public ticket sales | Open |
| D9 | Initial staff list and roles | Day 5 | Production permissions | Open |
| D10 | Brand colours, fonts and logos | Day 6 | Final visual polish | Proposed in D-002. Needs Thelma's sign-off |

## Raised during build

| # | Question | Needed by | Blocks |
| --- | --- | --- | --- |
| Q1 | Today is 18 Dec 2026. Week 1 would cross 25 Dec, 26 Dec and 1 Jan. Start Week 1 on 5 Jan 2027, or add 3 days as the PRD suggests? | Before Week 1 | Calendar only |
| Q2 | Which Vercel and Supabase accounts host staging? The PRD says Thelma owns production accounts. Sprint 0 staging is on the developer's Vercel account until hers exists. | Week 1, day 1 | Production setup |
| Q3 | Portrait files for `/public/images/thelma/` (hero.jpg, about-1.jpg, about-2.jpg, press-1.jpg). Until they arrive, the site shows labelled placeholders. | Day 8 | Final visual polish |
| Q4 | Which media logos may appear in the proof marquee? Staging shows neutral "Media name" placeholders. | Day 8 | Proof strip |
| Q5 | Thelma's public tagline. Staging uses draft copy marked for review. | Day 8 | Hero copy |
| Q6 | Bank accounts customers pay into (bank, account name, 10-digit number), and whether each business has its own. Enter them in Admin, Settings, Bank accounts. Until then pay links ask customers to message on WhatsApp. | Before the first pay link | Bank transfer payments |
| Q7 | Automatic reading of the amount on uploaded receipts. It would send receipt images to an AI service (for example Claude) and only pre-fill a suggestion; staff still type and confirm the amount. Approve sending receipts to a third party? | When convenient | Saves typing; not required |
| Q8 | Staff-recorded cash or POS payments with a second approver above ₦100,000 (FND-PAY-10 as written). Customer-uploaded transfers are built; is staff-recorded cash needed for launch? | Before R1 | Offline payments |
| Q9 | For Crystal Clean, how many hours of notice qualify for a refund, and what percentage of the paid deposit is refundable? No values are prefilled. | Before paid cancellations | Cancellation policy |
| Q10 | Which Crystal Clean line prices, extras and transport bands are approved? None are seeded. | Before sending live quotes | Catalogue |
| Q11 | Which service areas should appear on the public form? None are seeded. | Before launch | Area selection |
| Q12 | Which office number should field staff call for manager-mediated customer calls? Set `CRYSTAL_CLEAN_OFFICE_PHONE` when approved. | Before field launch | Call button |
| Q13 | Which coaching session names, durations, modes, fees, preparation notes and cancellation terms does Thelma approve? Nothing is seeded; Admin → Operations → Coaching sessions holds the settings. | Before public coaching launch | Bookable sessions and prices |
| Q14 | Please supply the approved short and long bio, headshots and speaking topic list for the press kit. | Before press kit launch | Downloads |
| Q15 | Answered in code (D-037, D-072): signing up with the same verified email claims earlier records automatically, never by name. Every confirmation email and success screen now invites the guest to create an account. Still for Thelma: whether guests should get a separate invite email after their first paid booking. | Before customer self-service | Account management and self-rescheduling |
| Q16 | Who owns delivery of scheduled coaching reminders from the notification router, and which email or push templates are approved? Phase B emits schedule and cancellation events with the 24-hour and 1-hour times. | Before first live coaching booking | Reminder delivery |
| Q17 | Which deposit terms, travel buffers and portfolio consent wording should Compere and Speaking use by default? Admin can set terms per quote and buffer per hold; no values are seeded. | Before first live engagement | Quotations and publication |
| Q18 | Public forms follow the PRD limit of 5 a minute and 20 an hour per address (SEC-09). Nigerian mobile carriers put many customers behind one shared address, so a busy ticket launch could turn real buyers away from `/api/tickets/orders`. Keep the PRD limit, or raise it for ticket orders (for example 30 a minute) during launches? | Before the first ticket launch | Ticket sales |
| Q19 | SEC-02 asks for a nonce-based Content Security Policy. Nonces make every page render on request, so static pages lose their cache (slower first load, Lighthouse target at risk). Shipped now (D-059): a strict policy that blocks every outside script, frame and form target, with inline scripts allowed only from this site. Move to nonces anyway? | Before launch | Security headers |
| Q20 | Vision Board Picnic: what time does it start and end, and how many people can attend? The flyer gives the day (Saturday 9 January 2027), not the time. Seeded as "time to be announced" (00:00) and a working limit of 100 registrations, 5 per order. Set both in Admin, Events; the page, tickets and emails update by themselves. Also: the flyer's QR code does not scan; reprint it pointing at /herhaven/vision-board-picnic if you want scans to land on the page. | Before the picnic tickets go out | Ticket emails and door capacity |
| Q21 | Should every HerHaven events invoice (the conference as well as the picnic) be paid into the ThelmaSays Productions Ecobank account? Migration 20261228000000 made it that business's account, as the flyer says. If the conference uses another account, add it in Admin, Settings, Bank accounts before its tickets open. | Before conference tickets open | Bank details on pay links |
