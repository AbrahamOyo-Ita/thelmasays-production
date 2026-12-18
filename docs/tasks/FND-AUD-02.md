# FND-AUD-02: Audit rows append-only

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.7 |
| Status | [x] Done (database and server) |

## Inputs
- None

## Outputs
- No UPDATE/DELETE grants for any app role; trigger raises on update/delete

## States
- n/a

## Edge cases
- Service role also blocked by trigger

## Tests that prove it (write first)
- [x] pgTAP: update and delete fail for authenticated and service_role

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- Triggers block UPDATE, DELETE and TRUNCATE for every role. pgTAP 002.
