# FND-ID-03: Claim guest records after verified sign-up

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1 |
| Status | [x] Done (D-037) |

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
- [x] Integration: guest enquiry, sign up same email, verify, record visible in portal (`tests/integration/customer-portal.test.ts`)
- [x] Negative: unverified user sees nothing; a namesake sees nothing (pgTAP 013)

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [x] Definition of done in CLAUDE.md met

## Result
- `crm.fn_claim_my_records()` links the oldest unlinked record with the confirmed email and writes `customer.claimed`. Other unlinked records with that email show in the portal and stay in the staff merge queue (`same_email`). A record already linked to another account is never shown or moved; Supabase emails are unique, so that only happens after an email change, which staff resolve in merge review.
