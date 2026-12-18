# FND-PAY-09: Refunds with approval and limits

| Field | Value |
| --- | --- |
| Sprint | Week 1 (service), Week 2 (UI) |
| Priority | Must |
| PRD | §7.4 |
| Status | [x] Done (database and server) |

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
- [x] pgTAP: denied without finance.refund.approve
- [x] Concurrency: two refunds of 60% each, one fails

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- fin.fn_request_refund / fn_decide_refund / fn_complete_refund. 50 parallel refunds never exceed paid.
