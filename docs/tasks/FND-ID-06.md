# FND-ID-06: Session lifetimes and re-auth for sensitive actions

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, ADM-012 |
| Status | [ ] Not started |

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
- [ ] Unit: requireRecentAuth boundary at 10:00 and 10:01
- [ ] E2E: idle admin is signed out

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
