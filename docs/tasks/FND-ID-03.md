# FND-ID-03: Claim guest records after verified sign-up

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1 |
| Status | [ ] Not started |

## Inputs
- Verified email

## Outputs
- crm.customers.user_id linked, audit row

## States
- Unclaimed, Claimed

## Edge cases
- Name match never claims
- Unverified email never claims
- Email already linked to another user goes to merge review

## Tests that prove it (write first)
- [ ] Integration: guest enquiry, sign up same email, verify, record visible in portal
- [ ] Negative: unverified user sees nothing

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
