# FND-CRM-04: Enquiry owner, SLA due time, timeline

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [x] Done (database and server) |

## Inputs
- unit SLA minutes (business hours, Africa/Lagos)

## Outputs
- owner_id, due_at, crm.enquiry_timeline

## States
- Within SLA, Overdue

## Edge cases
- Submitted Friday 6 PM: due Monday business hours

## Tests that prove it (write first)
- [x] Vitest: business-hours due_at calculator

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- owner_id, due_at from unit SLA, first_response_at, history and notes. Inbox UI comes with the admin inbox.
- Admin enquiry inbox: /admin/enquiries (status tabs with counts, business, overdue and mine filters, search, cursor paging, unanswered first) and /admin/enquiries/[id] (details, timeline, unit-scoped notes, next step with reasons, owner, contact, attribution). Live through RLS when a database is connected, labelled demo data otherwise. Tests: unit (state machine mirrors SQL), integration (RLS, filters, cursor, mutations), Playwright + axe on both viewports.
