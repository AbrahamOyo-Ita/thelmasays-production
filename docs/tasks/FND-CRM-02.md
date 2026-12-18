# FND-CRM-02: Matching on verified email or phone; merge review queue

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [x] Done (database and server) |

## Inputs
- Normalised email/phone

## Outputs
- crm.merge_candidates rows

## States
- Open, Merged, Dismissed

## Edge cases
- Name-only match never merges

## Tests that prove it (write first)
- [x] Vitest: matcher
- [x] Integration: unverified match produces candidate not link

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- Anonymous submissions never auto-link. Same email/phone goes to crm.duplicate_candidates. Verified contacts unique.
