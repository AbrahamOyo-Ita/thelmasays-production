# FND-CRM-05: Unit-scoped notes

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [x] Done (database and server) |

## Inputs
- note body, business_unit_id

## Outputs
- crm.notes with RLS by unit

## States
- n/a

## Edge cases
- Owner sees all; Crystal Clean staff never see Coaching notes

## Tests that prove it (write first)
- [x] pgTAP denied case: cleaning staff select coaching note returns 0 rows

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- crm.notes RLS by crm.note.read in the note's unit. pgTAP 003 denies Coaching notes to Crystal Clean.
