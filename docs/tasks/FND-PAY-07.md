# FND-PAY-07: Mismatches go to the exception queue

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- None

## Outputs
- fin.payment_exceptions, finance task, intent status Exception

## States
- Open, Resolved

## Edge cases
- Currency mismatch
- Amount less or more

## Tests that prove it (write first)
- [ ] Gherkin 'Amount mismatch is held' as integration test

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
