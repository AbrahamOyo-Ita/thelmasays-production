# FND-PAY-02: Invoices with deposits, balances, instalments

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [x] Done (database and server) |

## Inputs
- order, schedule

## Outputs
- fin.invoices (amount_kobo bigint > 0), INV-2026-000123 numbering

## States
- Draft, Issued, Void

## Edge cases
- Sum of instalments equals order total (check)

## Tests that prove it (write first)
- [x] Vitest: deposit 50% of ₦120,000 = 6,000,000 kobo
- [x] pgTAP: sum constraint

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- fin.invoices kinds full/deposit/balance/instalment, INV-YYYY-NNNNNN numbering. pgTAP 004.
