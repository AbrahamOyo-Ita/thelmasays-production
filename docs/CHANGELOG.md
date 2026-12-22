# Changelog

## Week 2: site content management (18 Dec 2026, branch feat/web-cms)

Local gate: typecheck, lint, 95 unit, 205 pgTAP, 22 integration, 46 Playwright (public and CMS). CI and Lighthouse not yet run.

- WEB-001: every public page is built from typed blocks with code defaults. A broken stored block falls back to its default and an unknown one is dropped. Text formats never emit HTML.
- WEB-002: draft, in review, scheduled, published, unpublished, through cms.fn_entry_transition with history and domain events. Owner and publishers publish directly; content editors submit for review. Stale saves get EDIT_CONFLICT.
- WEB-003: /preview/<page> at phone, tablet and desktop widths inside the editor. Editors only, 404 for everyone else, noindex, framed same-origin only (D-029).
- WEB-004: every publish stores an append-only revision. Restore or discard copies a version into the draft.
- WEB-007: page title, description and share image, falling back field by field. Share images follow the page.
- WEB-010: media library with upload (images 15 MB, MP4 and WebM 200 MB) straight to Supabase Storage with progress, required alt text, archive refused while live.
- WEB-013: announcement banner with exact Lagos start and end times, in Site settings.
- WEB-014: publishing revalidates the page's cache tag, so the next visit shows the change.
- WEB-015: paste a YouTube, TikTok or Facebook link (short links resolved), or upload a video. Players load only on play. Each item shows every page and section it is on, live or draft, with a link to that section.
- Admin: /admin/content (pages, site settings, media library), page editor with section outline, reorder, hide, add and remove, Ctrl+S, unsaved-changes warning.
- Local review: `pnpm db:dev` runs a persistent Postgres with a seeded owner (D-028). Routes: GET /api/cron/content, dev-only PUT /api/uploads/local and GET /api/media/*.
- Decisions D-025 to D-029.

## Week 1: shared foundation (18 Dec 2026)

Release gate: typecheck, lint, 51 unit, 143 pgTAP, 14 integration and concurrency, 60 Playwright, secret scan. All green.

- FND-AUTH-01..05: roles x business units, 14 seeded roles, 37 permission keys, sensitive keys need MFA and are never implied, revocation applies on the next query.
- FND-ID-04: staff invitations with hashed tokens and 72 hour expiry (database only).
- FND-AUD-01..03: append-only audit log written through audit.fn_log.
- FND-EVT-01..05: transactional outbox, PII-free payload check, per-consumer delivery queue with backoff and dead letter.
- FND-CRM-01..07: customers, enquiries, SLA due times, unit-scoped notes, state machine, duplicate review, merge, UTM capture.
- FND-PAY-01..09, 11: orders, invoices, intents, verified settlement, exception queue, derived payment status, expiry sweeper, refunds with limits, Paystack behind a provider interface.
- Routes: POST /api/payments/initialize, POST /api/webhooks/paystack, GET /api/cron/payments.
- S0-HOME: hero portrait in place; hero still fits the first viewport from 360x640 to 1920x1080.
- Decisions D-019 to D-024.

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
