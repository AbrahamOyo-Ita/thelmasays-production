# FND-AUD-02: Audit rows append-only

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.7 |
| Status | [ ] Not started |

## Inputs
- None

## Outputs
- No UPDATE/DELETE grants for any app role; trigger raises on update/delete

## States
- n/a

## Edge cases
- Service role also blocked by trigger

## Tests that prove it (write first)
- [ ] pgTAP: update and delete fail for authenticated and service_role

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
