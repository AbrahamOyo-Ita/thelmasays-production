# FND-CRM-01: Every inbound form creates or links a customer and an enquiry

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [ ] Not started |

## Inputs
- Form payload, unit, service, source, Idempotency-Key

## Outputs
- crm.customers (find or create), crm.enquiries, domain event enquiry.created

## States
- Enquiry: New

## Edge cases
- Same Idempotency-Key replays return the same enquiry
- Unverified matching email creates a new customer + merge candidate

## Tests that prove it (write first)
- [ ] Integration: two submits same key, one enquiry
- [ ] pgTAP: anon cannot select enquiries

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
