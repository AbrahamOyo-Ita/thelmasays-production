# FND-EVT-04: Retry with backoff then dead-letter

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [x] Done (database and server) |

## Inputs
- None

## Outputs
- Backoff 1, 5, 15, 60 min; dead-letter view; Sentry alert

## States
- Retry n, Dead

## Edge cases
- Poison message does not block the queue

## Tests that prove it (write first)
- [x] Vitest: backoff schedule
- [x] Integration: failing consumer ends Dead after 4 retries

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- core.fn_fail_event: 1, 5, 15, 60 minutes then dead; core.dead_letter_events view. pgTAP 002.
