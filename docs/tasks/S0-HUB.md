# S0-HUB: Work with Thelma hub

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §6 /work-with-thelma |
| Status | [x] Done (18 Dec 2026) |

## Inputs
- Four personal services: Speaking, Compere, Coaching, Productions

## Outputs
- /work-with-thelma with stacked scroll cards, Service JSON-LD per service, Request a quote CTAs

## States
- No price shown (WEB-006): every card says Request a quote

## Edge cases
- Reduced motion: cards stack statically as a list

## Tests that prove it (write first)
- [ ] 4 Service JSON-LD nodes
- [ ] Every CTA has an outcome-named label
- [ ] axe clean

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Sprint 0 result
- [x] 4 Service JSON-LD nodes verified by e2e
- [x] Stacked cards via sticky + vanilla scale controller (D-016)
- [x] Staging Perf 88, A11y/BP/SEO 100
- [ ] CTAs route to /contact until ENG-001 forms ship
