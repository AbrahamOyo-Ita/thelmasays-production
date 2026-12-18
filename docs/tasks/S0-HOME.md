# S0-HOME: Public homepage with signature motion

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §13 homepage order, WEB-001, WEB-007, WEB-008 |
| Status | [ ] Not started |

## Inputs
- Demo content in src/content (labelled)
- Portrait slot /public/images/thelma/hero.jpg (placeholder until supplied)

## Outputs
- / with: intro curtain, hero mask reveal + parallax, proof marquee, pinned horizontal businesses (snap carousel on mobile), featured work, upcoming, testimonials (demo), stats count-up (demo), insights + subscribe, footer sign-off

## States
- Upcoming hidden when no item
- Testimonials hidden in production unless verified (demo label in staging)

## Edge cases
- Reduced motion: no curtain, no Lenis, no pinning, static marquee
- JS disabled: all content readable
- Hero H1 in first paint (LCP)
- Touch device: no custom cursor

## Tests that prove it (write first)
- [ ] Playwright: exactly one H1, hero text visible without JS
- [ ] Playwright: reduced-motion emulation shows all sections, no pinned spacer
- [ ] axe clean
- [ ] Lighthouse mobile: Perf ≥ 90, A11y/SEO/BP 100

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
