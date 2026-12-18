# FND-AUTH-04: Sensitive keys never implied

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3 |
| Status | [ ] Not started |

## Inputs
- coaching.private_notes.read, recruitment.candidate.read, finance.*

## Outputs
- Check constraint / trigger: these keys only via explicit role_permissions rows, no wildcard inheritance

## States
- n/a

## Edge cases
- Manager role, technical admin role lack them by default

## Tests that prove it (write first)
- [ ] pgTAP: ops_manager and tech_admin denied on fin.invoices, coaching_private_records

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
