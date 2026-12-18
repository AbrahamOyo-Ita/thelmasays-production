# FND-PAY-04: Webhook signature then Verify Transaction

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4, §18 |
| Status | [x] Done (database and server) |

## Inputs
- Raw body, x-paystack-signature

## Outputs
- 401 on bad signature, verify call, compare reference/amount/currency/status

## States
- Received, Verified, Mismatch

## Edge cases
- Body re-serialised breaks HMAC: always use raw bytes

## Tests that prove it (write first)
- [x] Integration: tampered body 401
- [x] Integration: verify returns different amount: Exception

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- handlePaymentWebhook: HMAC SHA-512 check, receipt, Verify, settle. Body amounts ignored (test sends amount 1).
