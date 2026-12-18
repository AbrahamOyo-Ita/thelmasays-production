# FND-AUTH-03: Every server action checks permission and unit; RLS mirrors it

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3, §19 |
| Status | [x] Done (database and server) |

## Inputs
- Action context: user, unit

## Outputs
- authorize(key, unitId) wrapper for Server Actions; RLS policies calling auth_has_permission

## States
- n/a

## Edge cases
- Missing check in app still blocked by RLS (test with direct anon/authenticated client)

## Tests that prove it (write first)
- [ ] Lint rule or test that every exported action calls authorize
- [x] pgTAP denied cases per table

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- RLS on every table (pgTAP asserts none without). Domain functions call core.require_permission. Server runs users as `authenticated` (D-021).
