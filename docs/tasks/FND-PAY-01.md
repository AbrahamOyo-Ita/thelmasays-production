# FND-PAY-01: Billable orders linked by join table

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [x] Done (database and server) |

## Inputs
- source_type, source_id

## Outputs
- fin.billable_orders, fin.order_sources

## States
- n/a

## Edge cases
- One source can have several orders over time

## Tests that prove it (write first)
- [x] pgTAP: RLS customer sees own orders only; staff without finance.* denied

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- fin.billable_orders + fin.order_sources (unique per source). pgTAP 004.
