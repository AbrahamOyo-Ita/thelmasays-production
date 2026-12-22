# FND-ID-05: TOTP MFA for privileged staff

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, NFR-SEC-01 |
| Status | [~] Screens and server done; live test waits for Supabase (Q2) |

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
- [x] Playwright: finance user without aal2 redirected to two-step setup (`tests/e2e/live-auth.spec.ts`, runs with `E2E_LIVE=1` once Supabase is connected)
- [x] pgTAP: fin RLS checks auth.jwt() aal = aal2 (001, 004)

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Staff sign-in result
- Gate in requireStaff() + decideAdminAccess (unit tested), screens /admin/sign-in/code and /admin/sign-in/two-step-setup (QR + setup key), core.fn_my_access decides who needs MFA (pgTAP 006). Live Playwright spec waits for the Supabase project.
