# FND-ID-01: Email and password sign-up with verification

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1 |
| Status | [~] Screens and server done; live test waits for Supabase (Q2) |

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
- [ ] Playwright: sign up, cannot open portal until verified
- [ ] pgTAP: profiles RLS, user reads only own row; anon reads none

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Staff sign-in result
- Staff side done: sign-in, forgot and new password screens, generic errors, no enumeration. Customer portal sign-up comes with the portal.
