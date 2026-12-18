# FND-CRM-02: Matching on verified email or phone; merge review queue

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2 |
| Status | [ ] Not started |

## Inputs
- Normalised email/phone

## Outputs
- crm.merge_candidates rows

## States
- Open, Merged, Dismissed

## Edge cases
- Name-only match never merges

## Tests that prove it (write first)
- [ ] Vitest: matcher
- [ ] Integration: unverified match produces candidate not link

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
