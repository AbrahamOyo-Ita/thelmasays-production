# S0-SEO: SEO baseline: metadata, OG images, JSON-LD, sitemap, robots

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | WEB-007, WEB-008, WEB-009, NFR-PERF-01 |
| Status | [x] Done (18 Dec 2026) |

## Inputs
- Route list
- docs/SEO.md keyword map

## Outputs
- Title template 'Page | ThelmaSays'
- next/og images in brand style
- Person, Organization, WebSite, Service, LocalBusiness, BreadcrumbList JSON-LD
- sitemap.xml, robots.txt (admin, design, api disallowed)
- hreflang en-NG, canonicals

## States
- n/a

## Edge cases
- Admin and design routes noindex even if linked

## Tests that prove it (write first)
- [ ] Unit: every public route exports unique description < 160 chars
- [ ] Playwright: robots disallows /admin
- [ ] Lighthouse SEO 100

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Sprint 0 result
- [x] Title template, canonicals, hreflang, OG images, JSON-LD, sitemap, robots
- [x] Staging sends X-Robots-Tag noindex
- [x] docs/SEO.md keyword map and GBP checklist
- [ ] Event, JobPosting, Article, FAQPage schema arrive with their modules
