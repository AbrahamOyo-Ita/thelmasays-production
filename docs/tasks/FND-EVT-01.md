# FND-EVT-01: Transactional outbox

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [x] Done (database and server) |

## Inputs
- Transition functions

## Outputs
- core.domain_events insert in same transaction

## States
- n/a

## Edge cases
- Rolled-back transition leaves no event

## Tests that prove it (write first)
- [x] pgTAP: failed transition writes no event; successful writes exactly one

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- core.fn_emit_event is called inside every transition function, same transaction.
