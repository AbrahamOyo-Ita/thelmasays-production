# FND-CRM-01: Every inbound form creates or links a customer and an enquiry

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [x] Done (database and server) |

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
- [x] Integration: two submits same key, one enquiry
- [x] pgTAP: anon cannot select enquiries

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- crm.fn_intake_enquiry: customer + enquiry + history + event, idempotent. pgTAP 003, concurrency suite.
