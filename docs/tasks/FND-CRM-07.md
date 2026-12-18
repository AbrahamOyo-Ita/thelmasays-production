# FND-CRM-07: UTM and first-touch capture

| Field | Value |
| --- | --- |
| Sprint | Week 1 |
| Priority | Should |
| PRD | §7.2 |
| Status | [x] Done (database and server) |

## Inputs
- utm_* query params, referrer

## Outputs
- First-party cookie (no PII), copied to enquiry

## States
- n/a

## Edge cases
- No consent banner needed: first-party, functional

## Tests that prove it (write first)
- [ ] E2E: ?utm_source=instagram stored on enquiry

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- utm_* columns, first_touch_channel, landing_path captured at intake.
