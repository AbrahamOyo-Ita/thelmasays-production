# S0-CLN-FLOW: Crystal Clean request flow (front end, mock action)

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §8 customer flow, CLN-001, CLN-002, CLN-003 |
| Status | [ ] Not started |

## Inputs
- Zod schema shared client and server
- Demo service-area list

## Outputs
- /services/crystal-clean and /services/crystal-clean/request: 3 steps, error summary, confirmation with reference, status link placeholder, WhatsApp link

## States
- Step 1 service, step 2 space, step 3 contact, submitting, success, error

## Edge cases
- Reload restores draft (CLN-001)
- Double tap submits once (CLN-002, client key)
- Out-of-area accepted and flagged (CLN-003)
- Phone in 080, +234, 234 formats normalised to E.164

## Tests that prove it (write first)
- [ ] Vitest: phone normalisation table
- [ ] Vitest: schema rejects missing consent
- [ ] Playwright: complete flow on mobile viewport
- [ ] Playwright: reload mid-flow keeps values

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
