# FND-AUTH-01: Access = role permissions x unit assignment

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3 |
| Status | [ ] Not started |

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
- [ ] pgTAP: user with cleaning.manager in Crystal Clean denied in Coaching
- [ ] Vitest: permission resolution

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
