# FND-PAY-05: Idempotent processing

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [ ] Not started |

## Inputs
- None

## Outputs
- unique(provider, provider_transaction_id), webhook_receipts PK

## States
- n/a

## Edge cases
- Concurrent duplicate webhooks

## Tests that prove it (write first)
- [ ] Concurrency: 50 parallel identical webhooks: one transaction, one allocation, one push

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
