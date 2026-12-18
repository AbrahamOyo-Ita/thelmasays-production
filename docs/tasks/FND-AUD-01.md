# FND-AUD-01: Audit the listed actions

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.7 |
| Status | [~] In progress |

## Inputs
- actor, action, unit, target, metadata (no private text)

## Outputs
- audit.fn_log(...) used by transitions and actions

## States
- n/a

## Edge cases
- Login events from Supabase auth hook

## Tests that prove it (write first)
- [ ] Integration: status change, role change, export each produce one audit row

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- audit.fn_log used for roles, invites, merges, refunds, voids. Remaining actions are added with their features.
