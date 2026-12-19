# FND-AUD-03: Owner filters audit log

| Field | Value |
| --- | --- |
| Sprint | Week 1 / Week 2 UI |
| Priority | Must |
| PRD | §7.7 |
| Status | [x] Done |

## Inputs
- actor, unit, action, date range

## Outputs
- /admin/settings/audit with server pagination (ADM-010)

## States
- Loading, empty, results, error

## Edge cases
- Non-audit.read users get 404

## Tests that prove it (write first)
- [ ] pgTAP: select denied without audit.read
- [x] E2E: filters sync to URL; integration: filters by person, action and date, denied without audit.read

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- RLS: audit.read only. Filter UI lands with the admin shell.
