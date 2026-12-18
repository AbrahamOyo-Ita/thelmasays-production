# FND-EVT-01: Transactional outbox

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [ ] Not started |

## Inputs
- Transition functions

## Outputs
- core.domain_events insert in same transaction

## States
- n/a

## Edge cases
- Rolled-back transition leaves no event

## Tests that prove it (write first)
- [ ] pgTAP: failed transition writes no event; successful writes exactly one

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
