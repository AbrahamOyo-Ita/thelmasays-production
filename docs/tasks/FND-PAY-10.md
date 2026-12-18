# FND-PAY-10: Offline payments with proof and second approver

| Field | Value |
| --- | --- |
| Sprint | Week 1 (if time) |
| Priority | Should |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- amount, proof file, method

## Outputs
- fin.offline_payments, second approver above ₦100,000 (10,000,000 kobo)

## States
- Recorded, Approved, Rejected

## Edge cases
- Recorder cannot be the approver

## Tests that prove it (write first)
- [ ] pgTAP: same-user approval fails

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
