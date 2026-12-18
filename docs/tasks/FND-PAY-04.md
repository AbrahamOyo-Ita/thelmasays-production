# FND-PAY-04: Webhook signature then Verify Transaction

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4, §18 |
| Status | [ ] Not started |

## Inputs
- Raw body, x-paystack-signature

## Outputs
- 401 on bad signature, verify call, compare reference/amount/currency/status

## States
- Received, Verified, Mismatch

## Edge cases
- Body re-serialised breaks HMAC: always use raw bytes

## Tests that prove it (write first)
- [ ] Integration: tampered body 401
- [ ] Integration: verify returns different amount: Exception

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
