# FND-PAY-11: Payment provider interface

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [x] Done (database and server) |

## Inputs
- None

## Outputs
- src/domain/fin/providers/{types,paystack}.ts: initialize, verify, refund, verifySignature

## States
- n/a

## Edge cases
- Fake provider for tests

## Tests that prove it (write first)
- [ ] Contract tests run against fake and Paystack sandbox

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- PaymentProvider interface; PaystackProvider and FakeProvider (non-production only).
