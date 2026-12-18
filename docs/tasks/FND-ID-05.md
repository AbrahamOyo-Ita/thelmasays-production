# FND-ID-05: TOTP MFA for privileged staff

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, NFR-SEC-01 |
| Status | [ ] Not started |

## Inputs
- Supabase Auth MFA (TOTP)

## Outputs
- Middleware gate: aal2 required when user holds owner, finance.*, staff.* or private-record keys

## States
- Not enrolled, Enrolled, Verified this session (aal2)

## Edge cases
- Role granted mid-session forces enrolment on next request
- Lost device: owner resets, audited

## Tests that prove it (write first)
- [ ] Playwright: finance user without aal2 redirected to /admin/mfa
- [ ] pgTAP: fin RLS checks auth.jwt() aal = aal2

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
