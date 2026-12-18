# FND-PAY-03: Server-side checkout initialisation

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4, §18 |
| Status | [ ] Not started |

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
- [ ] Integration: request with amount: 1 still charges invoice amount
- [ ] Idempotency-Key replay returns same intent

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
