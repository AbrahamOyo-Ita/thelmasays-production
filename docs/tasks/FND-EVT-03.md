# FND-EVT-03: Queue worker drains events

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [x] Done (D-035) |

## Inputs
- Supabase Queues (pgmq)

## Outputs
- core.event_consumers(consumer, event_id, status)
- Worker route triggered by Cron

## States
- Pending, Processing, Done, Failed, Dead

## Edge cases
- Two workers never process the same message (visibility timeout)

## Tests that prove it (write first)
- [x] Integration: the notification worker drains the shared queue; routing is idempotent per event, recipient and kind (pgTAP 011)

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- Claim API with SKIP LOCKED and per-consumer state done (D-020). Worker: `src/domain/ntf/worker.ts`, `/api/cron/notifications` every minute plus a kick after each action.
