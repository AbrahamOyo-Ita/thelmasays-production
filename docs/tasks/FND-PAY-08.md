# FND-PAY-08: Pending intent sweeper

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- Cron every 15 min

## Outputs
- Verify Pending > 10 min; expire > 24 h

## States
- Pending to Succeeded, Failed, Expired

## Edge cases
- Webhook and sweeper race: idempotency holds

## Tests that prove it (write first)
- [ ] Integration: sweeper + webhook concurrently, one allocation

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
