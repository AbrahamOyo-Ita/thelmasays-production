# FND-ID-07: Phone E.164 and email normalisation

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, §4 |
| Status | [x] Done (database and server) |

## Inputs
- 080..., +234 80..., 234 80..., spaces and dashes

## Outputs
- src/lib/phone.ts normalizeNgPhone, src/lib/email.ts normalizeEmail; DB check constraint on E.164

## States
- n/a

## Edge cases
- Non-NG numbers with + kept if valid E.164
- 07x, 08x, 09x prefixes
- Too short or letters rejected with a helpful message

## Tests that prove it (write first)
- [x] Vitest table of 20 inputs
- [x] pgTAP: insert non-E.164 phone fails constraint

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- src/lib/phone.ts (E.164) + DB CHECK constraints on phone and lower-case email.
