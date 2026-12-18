# FND-PAY-05: Idempotent processing

| Field | Value |
| --- | --- |
| Sprint | Week 1, day 5 |
| Priority | Must |
| PRD | §7.4 |
| Status | [x] Done (database and server) |

## Inputs
- None

## Outputs
- unique(provider, provider_transaction_id), webhook_receipts PK

## States
- n/a

## Edge cases
- Concurrent duplicate webhooks

## Tests that prove it (write first)
- [x] Concurrency: 50 parallel identical webhooks: one transaction, one allocation, one push

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- unique(provider, provider_transaction_id) + webhook_receipts. 50 parallel deliveries allocate once.
