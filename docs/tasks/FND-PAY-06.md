# FND-PAY-06: Derived payment status

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4, §17 derived views |
| Status | [x] Done (database and server) |

## Inputs
- allocations, refunds, disputes

## Outputs
- fin.invoice_balance, fin.order_payment_status views; TS mirror for UI

## States
- Unpaid, Pending, Partially paid, Paid, Overpaid, Refund pending, Partially refunded, Refunded, Disputed, Reversed

## Edge cases
- No editable is_paid column anywhere

## Tests that prove it (write first)
- [x] Vitest: derivation table for all 10 states
- [x] pgTAP: view matches TS for fixtures

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- fin.derive_payment_status + views; TS mirror and fixtures cover all 10 states.
