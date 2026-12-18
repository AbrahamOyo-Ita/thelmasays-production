# SEC-01: Server secrets never reach the client

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 + Week 1 |
| Priority | Must |
| PRD | §19 SEC-01 |
| Status | [ ] Not started |

## Inputs
- Env var names: SUPABASE_SERVICE_ROLE_KEY, VAPID_PRIVATE_KEY, PAYSTACK_SECRET_KEY, RESEND_API_KEY

## Outputs
- src/lib/env.server.ts with `import 'server-only'`
- scripts/check-client-secrets.mjs scanning .next/static for secret values and patterns
- CI step after build

## States
- n/a

## Edge cases
- Secret absent in env: script still checks known prefixes (sk_live_, sk_test_, service_role JWT claim)

## Tests that prove it (write first)
- [ ] Script fails on a fixture bundle containing a planted key
- [ ] Script passes on clean build

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
