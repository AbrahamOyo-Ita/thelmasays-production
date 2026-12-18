# FND-AUTH-01: Access = role permissions x unit assignment

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3 |
| Status | [x] Done (database and server) |

## Inputs
- core.roles, core.role_permissions, core.staff_memberships(user, role, unit)

## Outputs
- auth_has_permission(key, unit_id) SECURITY DEFINER STABLE

## States
- n/a

## Edge cases
- Same user, different roles per unit
- Global roles (owner) with unit_id null match all units

## Tests that prove it (write first)
- [x] pgTAP: user with cleaning.manager in Crystal Clean denied in Coaching
- [x] Vitest: permission resolution

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- core.auth_has_permission(key, unit) over staff_memberships x role_permissions. pgTAP 001.
