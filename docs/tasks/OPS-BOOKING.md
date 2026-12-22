# OPS-BOOKING: Shared booking aggregate

| Field | Value |
| --- | --- |
| Release | R1 Operate, Phase A |
| Priority | Must |
| PRD | §8, §10 shared quotation, §16 |
| Status | [ ] In progress |

## Inputs

Kind, source record, date range and billing link.

## Outputs

Booking, transition history, domain events and derived payment status.

## States

submitted, under_review, quoted, awaiting_payment, confirmed, assigned, in_progress, completed, cancelled, disputed.

## Edge cases

Status column cannot be updated by app role; invalid moves denied.

## Tests that prove it (write first)

- [ ] pgTAP RLS/transition allowed and denied; integration acceptance; concurrency confirmation/assignment.

## Done when

- [ ] Tests above pass and `pnpm ci` is green.
- [ ] User flow, permissions, and docs meet `CLAUDE.md`.
