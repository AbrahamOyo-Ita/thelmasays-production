# FND-EVT-02: Event payloads contain IDs only

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [ ] Not started |

## Inputs
- None

## Outputs
- Check constraint / trigger rejecting payload keys like name, email, phone, note

## States
- n/a

## Edge cases
- Nested keys also checked

## Tests that prove it (write first)
- [ ] pgTAP: insert with payload {email} fails

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
