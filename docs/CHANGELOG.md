# Changelog

## Sprint 0: Showcase (18 Dec 2026)

Staging: https://thelmasays-staging.vercel.app (noindex). Everything numeric, every testimonial and every record is labelled Demo content.

### Shipped
- S0-DS: design system. Brand tokens (burgundy, pink, greyscale), Fraunces and Manrope, motion tokens, core components with all states, `/design` living reference, CI contrast check.
- S0-HOME: homepage with intro curtain, hero mask reveal and parallax, proof marquee, pinned horizontal businesses (snap carousel on mobile), featured work, stats count-up, testimonials, insights and subscribe, footer sign-off. Route wipe via the View Transitions API with a CSS fallback.
- S0-ABOUT, S0-HUB: About and Work with Thelma (stacked scroll cards).
- S0-CLN-FLOW: Crystal Clean landing page and 3-step request (CLN-001 draft restore, CLN-002 idempotent submit, CLN-003 out-of-area flag) posting to a mock action that returns a CC- reference, with a WhatsApp link and a demo status page.
- S0-ADMIN: admin PWA Today view (collections, Needs you with swipe and confirm, Next up, Activity), installable manifest (ADM-001), install guide (ADM-002), Enable notifications on tap only (ADM-003), test push through VAPID, branded offline page, update bar.
- S0-SEO: metadata template, OG images, JSON-LD, sitemap, robots, docs/SEO.md.
- SEC-01: server-only env module and a client-bundle secret scan in CI.

### Quality gate
- Unit 36/36, Playwright 50/50 (mobile + desktop, axe on every public page), contrast 40/40, secret scan clean.
- Lighthouse mobile (staging, run from a slow dev machine): Performance 85 to 96, Accessibility 100, Best Practices 100, SEO 100 on all six key pages.

### Known gaps
- Push not yet verified on Thelma's own Android and iPhone.
- Home and Work with Thelma below Performance 90 on the slow-machine run. Recheck on Lighthouse CI runners.
- CI workflow is written but has not run: the repo has no GitHub remote yet.
