# Phase A: quotations, bookings and Crystal Clean operations

Release: R1 Operate. Requirement IDs: CLN-003 to CLN-013, the shared quotation behaviour in PRD section 10,
and the Booking state machine in PRD section 16. Run this phase before Phase B: Phase B reuses what you build here.

## Read first

`AGENTS.md`, `CLAUDE.md`, `docs/BUILD-PATTERNS.md`, `docs/DECISIONS.md` (especially D-021 to D-032), then PRD
sections 7.4, 8, 10 (Shared quotation behaviour only), 14, 16, 17, 18, 19 and 23.

## What exists (do not rebuild)

- Crystal Clean request form → `crm.fn_intake_enquiry` → enquiry `CC-XXXXX` plus a private guest status link
  (`/r/[reference]?t=...`, `core.guest_tokens`, D-031).
- Admin enquiry inbox and detail (`/admin/enquiries`), enquiry state machine `crm.fn_enquiry_transition`.
- Billing: `fin.fn_create_order`, `fin.fn_issue_invoice`, payment intents, Paystack provider behind
  `src/domain/fin/providers` (fake provider for tests), webhook route with verify and allocation, refunds,
  derived payment status (`fin.derive_payment_status`, `src/domain/fin/payment-status.ts`).
- Roles and permissions (`core.roles`, `core.role_permissions`), staff invites, MFA gate, audit, outbox.
- Admin shell and dashboard primitives (D-032).

## Build, in this order

1. **Task files** for CLN-003 to CLN-013 plus `CLN-QUOTE` (shared quotation engine) and `OPS-BOOKING` (booking
   state machine). Each lists its tests.
2. **Service catalogue and settings** (CLN-003, CLN-006). Tables for service areas, service line items, extras,
   transport bands, quote validity (default 7 days) and the deposit rule per service (none, percentage or fixed;
   default 50%). **Seed no prices.** Prices are Thelma's to enter (CLAUDE.md rule 12). Admin screen at
   `/admin/settings/crystal-clean` for managers. The public form reads service areas from the database, with the
   current demo list as the labelled fallback when no database is connected.
3. **Quotation engine** (shared by Phase B). Quotes with versions and line items; states Draft, Sent, Viewed,
   Accepted, Declined, Expired, Superseded through `fn_quote_transition`. Only the latest sent version can be
   accepted. Accepting snapshots prices and creates the order and deposit invoice in the same transaction
   (CLN-005), idempotent on a key. Expiry runs from a cron route (new file under `src/app/api/cron/`).
4. **Booking aggregate** `ops.bookings`, generic by `kind` (cleaning now; coaching and engagement in Phase B),
   with the PRD section 16 machine via `ops.fn_booking_transition`, history, domain events, and two badges
   everywhere: operational status and derived payment status.
5. **Confirmation** (CLN-007): when the deposit rule is met and a date is fixed, the booking moves to Confirmed in
   the same transaction as the payment allocation (or through an idempotent hook that is safe under webhook
   replay). Prove it with a concurrency test that replays the webhook in parallel: one confirmation, one event.
6. **Guest pay path.** The customer accepts and pays from the status page without an account. Add a
   token-authorised checkout: the server checks that the guest token belongs to the enquiry that owns the invoice,
   then calls `startCheckout`. The amount always comes from the invoice. The callback returns to the status page,
   using the request origin. Idempotency-Key required.
7. **Assignment** (CLN-008): managers assign one or more staff. An exclusion constraint on staff time ranges
   blocks overlaps (`BOOKING_SLOT_UNAVAILABLE`). Concurrency test: two managers assigning the same person to
   overlapping jobs at once, exactly one wins.
8. **Staff jobs** (CLN-009, CLN-010): `field_staff` see only their assigned jobs: time, address, landmark, access
   notes, customer first name, and a call button. Record your masking approach as a decision. Start and Complete
   buttons; Complete needs at least one photo unless the manager waived it. Put file storage behind a small
   provider interface with a fake for tests (Supabase Storage is not connected yet).
9. **After the job** (CLN-011 to CLN-013): completion emits `booking.completed` (the 2-hour feedback message is
   sent by the notifications work, not by you). Review page reachable only for completed bookings. Reschedule and
   cancel requests from the status page, approved by a manager; refunds go through `fin.fn_request_refund` under a
   configurable cancellation policy (add the policy values to `docs/OPEN-QUESTIONS.md` for Thelma). Disputes open
   within 48 hours of completion.
10. **Admin views:** `/admin/operations` board by status (Submitted, Quoted, Awaiting payment, Confirmed, Assigned,
    In progress, Completed), a day view by staff member (drag to reassign is optional; buttons are fine), a job
    detail page, and a quote builder reached from the enquiry detail ("Build quote"). Use the D-032 panels.
11. **Status page** `/r/[reference]`: grows to show the quote (Accept, then "Pay ₦X deposit"), booking progress,
    reschedule, cancel, dispute and review, by state. Keep the minimal-data rule.

## Boundaries

- Migration timestamps: use only `20261219000000` to `20261219999999`.
- Do not edit: `src/app/admin/(app)/page.tsx` (Today), `src/domain/ntf/**`, `src/app/api/push/**`, the service
  worker, `src/components/admin/shell.tsx`. You may add entries to `src/components/admin/nav.ts` and icons to
  `icons.tsx`. Notifications and live Today data are being built in parallel; emit domain events and stop there.
- Additive changes only to `supabase/tests/_shim/supabase.sql` and `tests/integration/helpers.ts`.
- Work on the branch `codex/phase-a-crystal-clean` from `main`. Open a pull request. Do not merge it.

## Done when

- The PRD section 8 acceptance scenario passes as an integration test with the fake provider: a guest submits an
  office clean in Calabar, the manager quotes ₦120,000, the guest pays the ₦60,000 deposit, and the booking shows
  Confirmed and Partially paid. One `booking.confirmed` event. The assigned staff member sees that job and nothing
  else (pgTAP denied cases for other staff, other units and anon).
- E2E in demo mode covers the board, the quote builder and the status page states, axe clean on both projects.
- `pnpm ci` green, task files ticked, CHANGELOG and DECISIONS updated.
- In the PR description: what you built, decisions taken, open questions for Thelma, and anything you could not
  finish, stated plainly.
