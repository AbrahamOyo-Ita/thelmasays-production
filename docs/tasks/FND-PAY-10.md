# FND-PAY-10: Offline payments with proof and second approver

| Field | Value |
| --- | --- |
| Sprint | Week 1 (if time) |
| Priority | Should |
| PRD | §7.4 |
| Status | [~] Customer bank transfers done (D-034); staff-recorded cash with second approver waits for Q8 |

## Inputs
- amount, proof file, method

## Outputs
- fin.offline_payments, second approver above ₦100,000 (10,000,000 kobo)

## States
- Recorded, Approved, Rejected

## Edge cases
- Recorder cannot be the approver

## Tests that prove it (write first)
- [x] pgTAP 010: approval needs finance.offline.approve in that business and two-step sign-in; anon, managers and other businesses denied; double approval refused
- [x] Integration: upload, unpaid until approved, staff amount counts, overpayment capped, emails, concurrent approvals record one payment
- [ ] pgTAP: same-user approval fails (staff-recorded cash, Q8)

## Done when
- [ ] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
