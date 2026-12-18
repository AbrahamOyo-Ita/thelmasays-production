# FND-PAY-01: Billable orders linked by join table

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- source_type, source_id

## Outputs
- fin.billable_orders, fin.order_sources

## States
- n/a

## Edge cases
- One source can have several orders over time

## Tests that prove it (write first)
- [ ] pgTAP: RLS customer sees own orders only; staff without finance.* denied

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
