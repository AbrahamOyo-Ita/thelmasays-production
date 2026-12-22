# FND-AUTH-06: Break-glass access

| Field | Value |
| --- | --- |
| Sprint | Week 1 (if time) |
| Priority | Should |
| PRD | §7.3 |
| Status | [x] Done (D-038) |

## Inputs
- reason text, target unit

## Outputs
- core.break_glass_grants expires 1 h, owner push (Critical)

## States
- Active, Expired

## Edge cases
- Cannot extend; new grant needs new reason

## Tests that prove it (write first)
- [x] pgTAP: grant visible to auth_has_permission only before expiry (`014_break_glass`)
- [x] Audit row and domain event written; owner gets a Critical push (`tests/integration/break-glass.test.ts`)

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [x] Definition of done in CLAUDE.md met

## Result
- Screen: Settings, Emergency access. Who: owner, general manager, technical admin (global membership), with two-step sign-in and a sign-in in the last 10 minutes. What: the `unit_manager` role's non-sensitive permissions in one business for exactly 1 hour. Holder or owner can end it early.
