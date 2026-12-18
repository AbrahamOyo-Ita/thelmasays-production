# FND-AUTH-06: Break-glass access

| Field | Value |
| --- | --- |
| Sprint | Week 1 (if time) |
| Priority | Should |
| PRD | §7.3 |
| Status | [ ] Not started |

## Inputs
- reason text, target unit

## Outputs
- core.break_glass_grants expires 1 h, owner push (Critical)

## States
- Active, Expired

## Edge cases
- Cannot extend; new grant needs new reason

## Tests that prove it (write first)
- [ ] pgTAP: grant visible to auth_has_permission only before expiry
- [ ] Audit row and domain event written

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
