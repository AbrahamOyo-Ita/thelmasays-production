# Phase B: shared calendar, Coaching, Compere, Speaking and Productions

Release: R1 Operate. Requirement IDs: COA-001 to COA-013, ENG-001 to ENG-008, ENG-101 to ENG-104 and ENG-106
(ENG-105 is R3: skip it). Start only after Phase A is merged: you reuse its quotation engine and `ops.bookings`.

## Read first

`AGENTS.md`, `CLAUDE.md`, `docs/BUILD-PATTERNS.md`, `docs/DECISIONS.md`, the Phase A pull request description,
then PRD sections 9, 10, 14, 16 (Booking and Calendar reservation), 17, 18, 19 and 23.

## Build, in this order

1. **Task files** for every requirement ID above.
2. **Shared calendar** (COA-001 to COA-004). One calendar resource for Thelma. Reservations with states Held,
   Confirmed, Expired, Resolution, Released through `fn_reservation_transition`. A Postgres exclusion constraint on
   `tstzrange` (including buffers and travel time) stops overlapping Held or Confirmed reservations. Weekly
   availability rules plus date exceptions define bookable windows. Manual blocks (travel, personal) are
   reservations too. Slot generation lives in SQL or a pure TS function with unit tests across the Lagos day,
   minimum notice and buffers.
3. **Concurrency first.** Before the booking UI: two clients holding the same 10:00 slot within one second, exactly
   one Held, the other gets `BOOKING_SLOT_UNAVAILABLE` and the nearest open times. Also 20 parallel holds across
   overlapping slots: no overlap ever committed.
4. **Coaching** (COA-006 to COA-013). Session types admin (name, description, duration, fee, mode, notice, prep
   notes, policies; fee shown only once approved, never invented). Booking flow from PRD section 9: pick type, pick
   slot, 15-minute hold (configurable) with a visible countdown, details, pay through `startCheckout`. Verified
   payment converts Held to Confirmed; expiry releases; payment after expiry with a taken slot opens a Resolution
   task. Enquiry-only types create an enquiry instead. Guests can book, then get an account invite (reuse the
   claim flow from FND-ID-03 if done; otherwise record it as open). Private notes in `coaching_private_records`
   readable only with `coaching.private_notes.read` and assignment to the client, with pgTAP denied cases.
   Intake asks only what scheduling and delivery need: no free-text health or trauma fields. Booking path: Held,
   Confirmed, Completed, with No-show terminal.
5. **Engagements: Compere and Speaking** (ENG-001 to ENG-007). Separate public request forms (copy the Crystal
   Clean form pattern), creating enquiries. On submit, label the request Available, Conflict or Tentative conflict
   against the calendar; staff see the label, the client never does. 72-hour tentative holds, quotes with fee,
   travel, accommodation and per-diem lines plus deposit terms (Phase A engine), accepted quote plus deposit
   confirms the engagement and converts the hold. Engagement detail: run sheet file, contact on the day, dress
   code, arrival time. Portfolio publishing only with recorded organiser consent.
6. **Press kit** (ENG-008): a public page with a downloadable bio, headshots and topic list, without an account.
   Use named, empty content slots; never invent a bio or use photos of real people. Show the "Demo content"
   label until Thelma's content is in.
7. **Productions** (ENG-101 to ENG-104, ENG-106). Brief form with up to 5 files (behind the storage interface from
   Phase A). Brief creates an enquiry; Won converts it to a project. Versioned quotes; milestone invoices, each with
   its own due date. Portfolio only with client consent.
8. **Admin calendar** `/admin/calendar`: day and week views of every reservation (coaching, engagements, holds,
   blocks), colour-coded by unit with labels (never colour alone), block time, and availability settings. Use
   the D-032 visual language. Calendar entries deep-link to their booking or enquiry.
9. **ICS export** (COA-005, Should): a secret-URL feed of confirmed items, revocable.

## Boundaries

- Migration timestamps: use only `20261221000000` to `20261221999999`.
- Same file boundaries as Phase A (Today page, notifications, push, service worker and shell are being built in
  parallel). Reminders at 24 hours and 1 hour (COA-010) are delivered by the notifications work: you emit the
  events and store the scheduled times, and rescheduling must cancel and recreate them.
- Branch `codex/phase-b-calendar-coaching` from `main` after Phase A is merged. Open a pull request. Do not merge.

## Done when

- PRD section 9 acceptance passes as a concurrency test.
- The coaching flow passes end to end with the fake provider, including expiry, late payment and Resolution.
- An engagement request at an occupied time is labelled Conflict for staff and shows nothing different to the client.
- pgTAP denied cases for private notes, other units, anon and other customers.
- E2E in demo mode for the booking flow, engagement forms and admin calendar, axe clean on both projects.
- `pnpm ci` green, task files ticked, CHANGELOG and DECISIONS updated, PR description lists decisions, open
  questions and anything unfinished.
