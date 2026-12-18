# FND-PAY-09: Refunds with approval and limits

| Field | Value |
| --- | --- |
| Sprint | Week 1 (service), Week 2 (UI) |
| Priority | Must |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- amount_kobo, reason

## Outputs
- fin.refunds, never deletes transaction

## States
- Requested, Approved, Processing, Succeeded, Failed

## Edge cases
- Exceeds refundable balance: REFUND_EXCEEDS_BALANCE
- Two concurrent refunds cannot exceed balance (row lock)

## Tests that prove it (write first)
- [ ] pgTAP: denied without finance.refund.approve
- [ ] Concurrency: two refunds of 60% each, one fails

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
