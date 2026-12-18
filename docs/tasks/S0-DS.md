# S0-DS: Design system: tokens, type, motion primitives, core components

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §20 (a11y, states, microcopy), D-002 |
| Status | [x] Done (18 Dec 2026) |

## Inputs
- Palette, type and motion tokens from the brief
- PRD §20 component state list

## Outputs
- src/styles/tokens.css (@theme)
- components/ui: Button, Input, Field, Select, Radio cards, Badge, StatusBadge, Card, Tag, DemoLabel, SectionLabel, Divider
- components/motion: Reveal, SplitWords, MaskLines, ImageReveal, Marquee, CountUp, Magnetic, Cursor, SmoothScroll, Parallax
- /design route documenting every token, component and state (noindex)
- scripts/check-contrast.mjs wired into CI

## States
- Every interactive component: default, hover, focus-visible, active, disabled, loading, error

## Edge cases
- Reduced motion: every primitive renders final state with no transform
- Coarse pointer: cursor and magnetic effects disabled
- Loading button keeps its width
- Disabled button always has an explanation nearby

## Tests that prove it (write first)
- [ ] check-contrast exits 1 if any declared text pair is below 4.5:1 (3:1 for large)
- [ ] Vitest: contrast ratio maths against known pairs (#000/#fff = 21)
- [ ] Playwright + axe: /design has zero serious issues
- [ ] Visual check at 360, 768, 1280, 1536

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Sprint 0 result
- [x] Tokens in src/styles/tokens.css, Tailwind palette reset
- [x] check-contrast: 40 pairs pass, tests prove it fails below AA
- [x] /design documents colour, type, buttons (all states), badges, inputs, motion, imagery
- [x] axe clean on /design (Playwright, mobile + desktop)
- [ ] Storybook not added: /design route chosen (brief allows either)
