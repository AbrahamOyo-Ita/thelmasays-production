# FND-CRM-03: Merge keeps history and rewrites FKs in one transaction

| Field | Value |
| --- | --- |
| Sprint | Week 1 |
| Priority | Should |
| PRD | §7.2 |
| Status | [ ] Not started |

## Inputs
- survivor_id, merged_id

## Outputs
- fn_customer_merge rewrites FKs, tombstone, audit

## States
- n/a

## Edge cases
- Failure mid-way rolls back fully

## Tests that prove it (write first)
- [ ] pgTAP: all FKs point to survivor, audit row exists

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
