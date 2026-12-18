# FND-CRM-03: Merge keeps history and rewrites FKs in one transaction

| Field | Value |
| --- | --- |
| Sprint | Week 1 |
| Priority | Should |
| PRD | §7.2 |
| Status | [x] Done (database and server) |

## Inputs
- survivor_id, merged_id

## Outputs
- fn_customer_merge rewrites FKs, tombstone, audit

## States
- n/a

## Edge cases
- Failure mid-way rolls back fully

## Tests that prove it (write first)
- [x] pgTAP: all FKs point to survivor, audit row exists

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- crm.fn_merge_customers rewrites every FK found in the catalogue in one transaction, audited. pgTAP 003.
