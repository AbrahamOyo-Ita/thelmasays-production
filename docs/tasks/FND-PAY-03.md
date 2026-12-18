# FND-PAY-03: Server-side checkout initialisation

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4, §18 |
| Status | [x] Done (database and server) |

## Inputs
- invoiceId, channel (no amount)

## Outputs
- fin.payment_intents, Paystack initialize with server amount

## States
- Created, Pending

## Edge cases
- Client-sent amount ignored and logged
- Already-paid invoice returns error

## Tests that prove it (write first)
- [x] Integration: request with amount: 1 still charges invoice amount
- [ ] Idempotency-Key replay returns same intent

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- fin.fn_create_payment_intent has no amount argument; POST /api/payments/initialize logs client amounts. Integration tests.
