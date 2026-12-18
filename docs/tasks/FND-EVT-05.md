# FND-EVT-05: Event envelope fields

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [x] Done (database and server) |

## Inputs
- None

## Outputs
- type, version, unit, aggregate, actor, occurred_at, correlation_id NOT NULL where required

## States
- n/a

## Edge cases
- System actor has actor_type 'system', actor_id null

## Tests that prove it (write first)
- [x] pgTAP: column constraints

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- type, version, unit, aggregate, actor, occurred_at, correlation_id (set per transaction by withTx).
