# FND-ID-06: Session lifetimes and re-auth for sensitive actions

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, ADM-012 |
| Status | [~] Screens and server done; live test waits for Supabase (Q2) |

## Inputs
- Supabase session settings
- last_reauth_at claim/cookie

## Outputs
- Customer 30 days, admin 12 h idle
- requireRecentAuth(10 min) helper

## States
- Fresh, Stale (needs re-auth), Expired

## Edge cases
- Refund older than 10 min since auth prompts password or TOTP

## Tests that prove it (write first)
- [x] Unit: requireRecentAuth boundary at 10:00 and 10:01 (`tests/unit/auth-gate.test.ts`)
- [x] E2E: idle admin is signed out (`tests/e2e/live-auth.spec.ts`, runs with `E2E_LIVE=1` once Supabase is connected)

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Staff sign-in result
- 12 hour admin idle sign-out in the proxy, isRecentAuth/hasRecentAuth helpers (10:00 passes, 10:01 fails, unit tested). Customer 30-day lifetime is a Supabase setting (docs/SUPABASE-SETUP.md).
