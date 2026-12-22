# FND-ID-01: Email and password sign-up with verification

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1 |
| Status | [x] Done (D-037). Live sign-up spec runs once Supabase is connected |

## Inputs
- email, password (min 10 chars, breached-password check via Supabase)

## Outputs
- auth.users row, core.profiles row via trigger
- Verification email (Resend template v1)

## States
- Unverified, Verified

## Edge cases
- Portal routes redirect unverified users to /verify
- Duplicate email returns generic message (no enumeration)
- Rate limit 10 per 15 min per account

## Tests that prove it (write first)
- [x] Playwright: account screens, portal and Updates (`tests/e2e/account.spec.ts`); live sign-up path in `tests/e2e/live-auth.spec.ts`, skipped until Supabase env is set
- [x] pgTAP: `013_customer_portal` (unconfirmed email sees and claims nothing; anon denied)

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [x] Definition of done in CLAUDE.md met

## Staff sign-in result
- Staff side done: sign-in, forgot and new password screens, generic errors, no enumeration. Customer portal sign-up comes with the portal.

## Customer result
- `/account/sign-up`, `/sign-in`, `/forgot`, `/new-password`, `/check-email`, `/account/auth/confirm`. Same answer for new and existing emails. Unconfirmed sessions go to check-email (not /verify). The proxy guards `/account`; no 12 hour idle rule for customers.
