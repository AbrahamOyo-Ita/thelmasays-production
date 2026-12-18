# FND-CRM-04: Enquiry owner, SLA due time, timeline

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [ ] Not started |

## Inputs
- unit SLA minutes (business hours, Africa/Lagos)

## Outputs
- owner_id, due_at, crm.enquiry_timeline

## States
- Within SLA, Overdue

## Edge cases
- Submitted Friday 6 PM: due Monday business hours

## Tests that prove it (write first)
- [ ] Vitest: business-hours due_at calculator

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
