# FND-CRM-05: Unit-scoped notes

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [ ] Not started |

## Inputs
- note body, business_unit_id

## Outputs
- crm.notes with RLS by unit

## States
- n/a

## Edge cases
- Owner sees all; Crystal Clean staff never see Coaching notes

## Tests that prove it (write first)
- [ ] pgTAP denied case: cleaning staff select coaching note returns 0 rows

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
