# FND-AUTH-03: Every server action checks permission and unit; RLS mirrors it

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3, §19 |
| Status | [ ] Not started |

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
- [ ] pgTAP denied cases per table

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
