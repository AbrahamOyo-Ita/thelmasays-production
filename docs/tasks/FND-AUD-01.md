# FND-AUD-01: Audit the listed actions

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.7 |
| Status | [x] Done |

## Inputs
- actor, action, unit, target, metadata (no private text)

## Outputs
- audit.fn_log(...) used by transitions and actions

## States
- n/a

## Edge cases
- Login events from Supabase auth hook

## Tests that prove it (write first)
- [x] Integration: status change, role change and receipt view each produce one audit row (exports are audited when exports ship)

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- audit.fn_log used for roles, invites, merges, refunds, voids. Remaining actions are added with their features.
- Migration 1500: a trigger on every status history table logs `<thing>.status_changed`; logins and two-step codes, receipt views, roles, invites, money actions and merges are logged by their functions.
