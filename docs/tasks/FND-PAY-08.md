# FND-PAY-08: Pending intent sweeper

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [x] Done (database and server) |

## Inputs
- Cron every 15 min

## Outputs
- Verify Pending > 10 min; expire > 24 h

## States
- Pending to Succeeded, Failed, Expired

## Edge cases
- Webhook and sweeper race: idempotency holds

## Tests that prove it (write first)
- [x] Integration: sweeper + webhook concurrently, one allocation

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- GET /api/cron/payments (CRON_SECRET): fn_intents_to_reverify + fn_expire_intents. Schedule with Supabase Cron once hosted.
