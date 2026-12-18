# FND-PAY-02: Invoices with deposits, balances, instalments

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- order, schedule

## Outputs
- fin.invoices (amount_kobo bigint > 0), INV-2026-000123 numbering

## States
- Draft, Issued, Void

## Edge cases
- Sum of instalments equals order total (check)

## Tests that prove it (write first)
- [ ] Vitest: deposit 50% of ₦120,000 = 6,000,000 kobo
- [ ] pgTAP: sum constraint

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
