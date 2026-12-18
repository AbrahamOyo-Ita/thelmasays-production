# S0-ABOUT: About page

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §6 About, WEB-008 (Person JSON-LD) |
| Status | [ ] Not started |

## Inputs
- Draft bio marked for review
- Portrait slots about-1.jpg, about-2.jpg

## Outputs
- /about: editorial bio, career timeline, values, media, press kit CTA
- Person + BreadcrumbList JSON-LD

## States
- Press kit link shows 'Coming soon' until ENG-008 ships

## Edge cases
- No invented credentials: timeline entries are clearly placeholders

## Tests that prove it (write first)
- [ ] JSON-LD validates (schema shape test)
- [ ] One H1
- [ ] axe clean

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
