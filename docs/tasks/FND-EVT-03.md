# FND-EVT-03: Queue worker drains events

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [~] In progress |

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
- [ ] Integration: 100 events, 2 workers, each consumer processes each once

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- Claim API with SKIP LOCKED and per-consumer state done (D-020). Worker process lands with ntf (notifications).
