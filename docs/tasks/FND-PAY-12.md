# FND-PAY-12: Card payments ready for live keys

| Field | Value |
| --- | --- |
| Release | R1 |
| Priority | Must |
| PRD | §7.4, §16, §18 (extends FND-PAY-03 to 09) |
| Status | [~] Built. Waiting for Thelma's keys and a live ₦100 check |

## Inputs
- Invoice number and private token. No amount.

## Outputs
- Pay button on every pay link, result shown on return, online payments and exceptions in Finance, refunds sent to Paystack

## Edge cases
- Card and bank transfer both paid, declined then paid, paid after expiry, lost webhook, lost refund answer, chargeback, test key on the live site

## Tests that prove it (write first)
- [x] pgTAP 030: owner and finance cannot settle, move refunds or record disputes by hand
- [x] Integration: pay link, return, double payment, lost webhook, refunds (10 parallel workers, one refund), disputes, finance view
- [x] Unit: both webhook signatures, event parsing, refund 409, provider choice
- [ ] Contract check against Paystack with a real test key
- [ ] Live ₦100 payment and refund

## Done when
- [ ] Definition of done in CLAUDE.md met
