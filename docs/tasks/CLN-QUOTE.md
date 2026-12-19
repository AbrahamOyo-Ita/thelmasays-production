# CLN-QUOTE: Shared quotation engine

| Field | Value |
| --- | --- |
| Release | R1 Operate, Phase A |
| Priority | Must |
| PRD | §8, §10 shared quotation, §16 |
| Status | [ ] In progress |

## Inputs

Source record, versioned line items, validity and guest token.

## Outputs

Reusable quote aggregate and transition function for Phase B.

## States

draft, sent, viewed, accepted, declined, expired, superseded.

## Edge cases

Money snapshot immutable after acceptance; latest sent version only.

## Tests that prove it (write first)

- [ ] unit price arithmetic; pgTAP state/RLS; integration expiry and idempotency; concurrency acceptance.

## Done when

- [ ] Tests above pass and `pnpm ci` is green.
- [ ] User flow, permissions, and docs meet `CLAUDE.md`.
