# FND-PAY-06: Derived payment status

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4, §17 derived views |
| Status | [ ] Not started |

## Inputs
- allocations, refunds, disputes

## Outputs
- fin.invoice_balance, fin.order_payment_status views; TS mirror for UI

## States
- Unpaid, Pending, Partially paid, Paid, Overpaid, Refund pending, Partially refunded, Refunded, Disputed, Reversed

## Edge cases
- No editable is_paid column anywhere

## Tests that prove it (write first)
- [ ] Vitest: derivation table for all 10 states
- [ ] pgTAP: view matches TS for fixtures

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
