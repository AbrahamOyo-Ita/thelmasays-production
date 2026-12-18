# FND-AUTH-02: Seed 14 roles and permission keys; custom roles

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3 |
| Status | [x] Done (database and server) |

## Inputs
- Blueprint role list (not in repo, see D-011: draft list in migration, owner confirms D9)

## Outputs
- Seed migration, admin screen to compose custom roles from existing keys

## States
- n/a

## Edge cases
- Custom role cannot include a key the creator does not hold

## Tests that prove it (write first)
- [x] pgTAP: 14 roles exist, every key referenced is defined
- [ ] Negative: non-owner cannot create roles

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- 14 roles and 37 permission keys seeded (draft pending D9). core.fn_create_role cannot grant keys the creator lacks. pgTAP 001.
