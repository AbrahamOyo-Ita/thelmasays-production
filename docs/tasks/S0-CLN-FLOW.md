# S0-CLN-FLOW: Crystal Clean request flow (front end, mock action)

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §8 customer flow, CLN-001, CLN-002, CLN-003 |
| Status | [x] Done (18 Dec 2026) |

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

## Sprint 0 result
- [x] E2E: full flow, error summary, draft restore after reload, double tap = one POST, phone message
- [x] Schema shared client/server, lazy-loaded on client (D-018)
- [x] Staging Perf 96, A11y/BP/SEO 100
- [ ] Photos are selected but not uploaded in Sprint 0
- [ ] CLS 0.051 from form skeleton swap (under 0.1 budget); tighten skeleton heights
