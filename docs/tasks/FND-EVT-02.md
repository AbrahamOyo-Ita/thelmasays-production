# FND-EVT-02: Event payloads contain IDs only

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.5 |
| Status | [x] Done (database and server) |

## Inputs
- None

## Outputs
- Check constraint / trigger rejecting payload keys like name, email, phone, note

## States
- n/a

## Edge cases
- Nested keys also checked

## Tests that prove it (write first)
- [x] pgTAP: insert with payload {email} fails

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- CHECK constraint rejects PII keys at any depth. pgTAP 002. Integration asserts no name/email in payloads.
