# Changelog

## Card payments ready for Paystack keys (2 Jan 2027)

- D-082: with a Paystack key set, every pay link (tickets, training, HerHaven, vendors, productions, deposits) takes card, USSD or transfer and confirms by itself. Bank transfer with a receipt stays as the second choice.
- Customers see the real result when they come back from Paystack.
- Finance lists online payments and anything that needs a person, with what to do.
- Approved card refunds are sent to Paystack and followed until done. Chargebacks alert the team.
- Paying twice no longer over-credits an invoice. Setup: `docs/PAYSTACK-SETUP.md`.

## Live on Netlify (31 Dec 2026)

- D-081: the site runs on Netlify at thelmasays.netlify.app. Form flood protection now works at Netlify's edge, and sign-in emails link to the live address.

## Admin phone navigation (30 Dec 2026)

- D-080: on phones, Messages is a speech bubble beside the tab bar with the waiting count inside it. The other tabs sit in a lighter glass capsule with more room, and the current one shows its name.

## Hosting on Netlify (30 Dec 2026)

- D-079: the site can be hosted on Netlify. Scheduled jobs run from Supabase, so they work on any host. Steps in `docs/NETLIFY.md`.

## Website chat and contact details (30 Dec 2026)

- D-078: visitors message the team from the contact page and get a private chat on the site, with photos, documents and voice notes. WhatsApp and email stay available, prefilled with what they typed.
- Admin Messages: every chat in one list, like WhatsApp, with read ticks, a waiting count, mark done and reopen. Messages is the second tab on phones.
- The visitor is emailed when the team replies and they have left the page.
- The business email and WhatsApp number are set in the environment and used in the footer, the contact page, search data and every email.

## Remove a cleaner from a booking (29 Dec 2026)

- CLN-008: a manager can take a team member off a booking that has not started. Their time is free for another job at once.

## Designed emails and tickets (29 Dec 2026)

- D-077: 58 designed emails, one for every scenario, each with a plain-text version. Preview them all at `/design/emails`.
- New customer emails: quote ready, deposit due, booking confirmed, rescheduled and cancelled, the day-before reminder (and an hour before coaching), how did we do, transfer receipt received, refund approved and sent, milestone invoices, certificates, hiring stages, employer decisions and the day-before event reminder. Each is sent once, logged without personal data, and retried if the provider fails.
- Event tickets: four designed styles chosen per event in the admin. The ticket page and the ticket email match, and the email QR code shows in Gmail and Outlook.
- Email can be sent through Gmail (SMTP with an app password) before a domain is bought, or through Resend. See `docs/EMAIL-SETUP.md`.
- The Supabase sign-in emails (confirm email, reset password) use the same design.

## Browser tests stay off the real database (29 Dec 2026)

- `pnpm test:e2e` now runs the site in demo mode with the Supabase, email, payment and Sentry keys blank, and refuses a build that is connected to Supabase. Build with `pnpm build:demo` first.

## Sentry connected (28 Dec 2026)

- D-076: server errors, traces and logs go to Sentry with readable stack traces, scrubbed of personal data. No JavaScript added to public pages.

## Supabase connected: sign-in setup and a password reset fix (28 Dec 2026)

- Fixed: a staff password reset link opened the dashboard instead of the new password page (FND-ID-01).
- Fixed: the documented reset email sent customers to the staff page. One template now serves both.
- `pnpm setup:auth` applies the Supabase sign-in settings, redirect URLs and email templates.

## JavaScript budget (28 Dec 2026)

- D-075: every public page loads under 150 KiB of JavaScript (was 164 to 254 KiB). Links prefetch on intent, images render without client code, analytics load as plain Vercel scripts, error capture runs before first paint, and the cleaning request form renders on the server and loads its later steps on first touch.
- Error monitoring now also catches errors before the page hydrates and scripts that fail to load.
- New guards: Lighthouse CI script-size assertion and a browser test over every public page.

## Audit fixes (28 Dec 2026)

- D-072: branded emails; confirmations for cleaning, speaking, compere, productions and coaching requests; card payment receipts; status links and an account invitation on every confirmation.
- D-073: cookieless website analytics (the 11 PRD events) and real-visitor speed; browser and server errors to Sentry, scrubbed of personal data.
- Fix: card payers returned from Paystack to a missing page; new `/payments/return`.
- D-074: Lighthouse Best Practices 100 on form pages (jitless Zod); italic-only serif font.

## HerHaven wheel and one-screen picnic (28 Dec 2026)

- D-070: inner-page heroes match the width of the cards under them. New About hero on one screen. Work with Thelma hero rebalanced, with jump links to each service.
- D-069: the HerHaven hero shows its offers on a picker wheel that rolls without end, with a pause button and a still version for reduced motion.
- The Vision Board Picnic hero fits one screen from 360 px phones to 1920 px desktops.
- Home hero: her role on one line, no rule beside it. The site counts 6 businesses.

## Fix: blank sections below the home hero (28 Dec 2026)

- Local dev opened at 127.0.0.1 or from a phone on the same Wi-Fi never started React, so every scroll reveal stayed invisible. `next dev` now trusts this machine's own addresses.
- Safety net on every page: if the reveal script has not started within 4 seconds, all content shows without animation.
- Test: home sections appear with scripts blocked.
- The pre-paint script no longer triggers React's "script tag" console error when React re-renders the page in the browser.

## Owner review, second pass: business grid and new footer (28 Dec 2026)

- D-068: businesses in a calm grid with one pill button each, straight to the right form; no pinned scroll, no GSAP. No "Request a quote" chip until a price is approved.
- Clearer section captions as pill tags; the home intro drops its two chips; the newsletter field is a full pill.
- New footer after the owner's reference: gradient call-to-action card, link columns, newsletter, small-print strip.
- Fixed: overlapping names in the proof row; hiring links that looped between Services and Contact; a dead coaching link on Contact.
- Tests: business buttons open working pages, marquee copies never overlap, footer links.

## Owner review: pill nav, full-bleed site and a faster feel (28 Dec 2026)

- D-067: the blush frame is gone and the site fills the screen. The header is a floating glass pill with a sliding thumb on the current page; on phones the menu drops down as a rounded card.
- Every button is a full pill. Hover underlines are gone: standalone links are soft pink pills with an arrow; links inside sentences keep a fine pink hairline.
- Kind words is a bento, each quote naming and linking its service. HerHaven's "How applying works" is a journey with timings; its hero cards show what HerHaven offers. Cue cards are glass on the stage.
- Faster: native scrolling (Lenis removed), no custom cursor, no route wipe, no intro curtain, no SVG grain. Eight pages that rendered on every visit are now cached for one to five minutes.
- Tests: pill nav and phone menu, HerHaven steps.

## A modern, feminine look and the Vision Board Picnic (28 Dec 2026)

- D-066: the site sits in a blush frame. New home hero ("Hello, I'm Thelma *Benson*", portrait card with quick links, her line and proof), a two-tone intro with two image tiles, a calmer proof row and a centred numbers band. Buttons are pills with a round arrow badge.
- D-062: Geist for headings and text, Instrument Serif italic only for accent words. No tracked capitals in labels.
- D-063: inner pages open on a lit stage with her portrait or cue cards; business cards carry their kind in the serif accent; placeholder art is light on a stage. About shows her headshot until its own portrait arrives.
- D-064: admin glass. Quick actions (+ or Cmd/Ctrl+K), glass alert banners, a sliding tab thumb, app icon shortcuts. Fixed: blur never rendered because the CSS build dropped the standard `backdrop-filter` line.
- D-065, EVT-010: `/herhaven/vision-board-picnic`, with copyable Ecobank details and the standard ticket checkout. Migration 20261228000000, pgTAP 026 (11). Events without a set start time show "time to be announced". Picnic featured on Home and HerHaven.
- Tests: `eventWhen` unit tests; two pgTAP checks no longer trip on random hex IDs or seeded deliveries.

## Polish, security headers and rate limits (27 Dec 2026)

- D-061: inner pages (Crystal Clean, Services, Training, HerHaven, Conference, Contact, Work with Thelma) open with the brand arch; sign-in screens show Thelma's portrait in the arch; the home page video is a branded poster that loads YouTube only on play; the footer links each business to its next step; the press kit card and Crystal Clean service area band are restyled.
- Fixed: About showed "Portrait slot: /images/thelma/about-1.jpg" to visitors while photos are pending. The live site now shows only the artwork.
- Fixed: the event door scanner could not open the camera because Permissions-Policy turned it off site-wide.
- D-059: Content Security Policy and Cross-Origin-Opener-Policy on every route.
- D-060, SEC-09: public forms limited to 5 a minute and 20 an hour per address. Migration 20261227000000, pgTAP 025 (12), unit and concurrency tests.
- Local Playwright runs use 3 workers (`PW_WORKERS` to change) so the suite does not time out on smaller machines.

## Pages from blocks (21 Dec 2026)

- WEB-001, D-052: build new pages in Admin, Content, Pages from ten blocks (hero, text, image, cards, call to action, FAQ, testimonials, stats, form, events). Publishers publish numbered versions; drafts never show.
- Migration 2700, pgTAP 024 (14), unit, integration and e2e tests.

## Site content, prices and policies (21 Dec 2026)

- WEB-005, WEB-006, WEB-013, D-051: edit the business and service cards, their prices, the privacy, terms and booking policies, and a site banner from Admin, Content, Site. Prices go live only when a publisher approves them; otherwise the card says Request a quote.
- Footer policy links now open real pages. Fixed a desktop crash when leaving the home page by a link.
- Migration 2600, pgTAP 023 (18), integration and e2e tests.

## Phase B: calendar, coaching, engagements and productions (21 Dec 2026)

- One Lagos calendar resource with exclusion enforced capacity, buffer-aware slots, availability rules, date exceptions, admin day and week views, manual blocks and a revocable owner ICS feed. Concurrent holds are serialised per resource to avoid a PostgreSQL exclusion index deadlock.
- Coaching session types, public slots and timed holds, checkout through the Phase A payment path, confirmed bookings after verified payment, late payment Resolution tasks, private notes, staff delivery controls, meeting links and reminder schedule events. Session fees remain hidden until approved.
- Compere and Speaking request forms, staff-only conflict labels, 72-hour tentative holds, accepted quotes and deposits through Phase A, engagement delivery details, private run sheets and organiser consent for public portfolio items.
- Press kit with named empty content slots and a Demo content label until approved material is supplied.
- Production briefs with up to five private files, automatic Won-to-project conversion, Phase A quote versions, milestone invoices with individual Lagos due dates and consent-gated portfolio items.
- Money, capacity and privacy tests preceded implementation. Admin calendar, coaching settings, production brief, coaching booking, engagement forms and press kit have mobile and desktop browser coverage.


## Phase A: Crystal Clean bookings (18 Dec 2026)

- Service areas, quote catalogue and configurable deposit, validity and cancellation rules, with no prices or service areas seeded.
- Versioned quotations, guest acceptance and invoice creation, guest checkout, quote expiry, booking transitions and payment-triggered confirmation.
- Staff assignment with overlap protection, field jobs, private completion photos or manager waiver, reviews, change requests and disputes.
- Operations board, day view, job detail and quote builder; guest booking status and actions.
- Money, privacy, acceptance and concurrency tests, plus demo browser checks on mobile and desktop.

## Training registration (18 Dec 2026)

- TRN-001..003, D-036: `/services/training` lists open cohorts with dates, fee and seats left. Register in one form; paid cohorts hold your seat for 30 minutes and open the pay page with the bank details showing. Free cohorts confirm at once; full cohorts take a waitlist.
- The seat stays yours while your receipt is checked, and confirms itself when Finance confirms the payment. Freed seats are offered to the waitlist for 24 hours by email.
- Admin, More, Training: programmes, cohorts with seat bars, class lists, open and close registration, cancel a registration.
- Migration 1400, pgTAP 012 (37), integration and a concurrency test (20 people, 5 seats).

## Notifications (18 Dec 2026)

- NTF-001..012, D-035: alerts for new enquiries, receipts to check, payments, refunds and registrations reach the right people's phones by push, and always land in the admin Inbox with read, opened and delivery state.
- Quiet hours (10 PM to 7 AM by default) hold Normal alerts for a 7 AM email digest; Critical always comes through. Choose per kind and per business in Settings, Notifications, and remove old devices there.
- Bell with unread count in the admin header. Background failures alert the technical admin.

## Receipt upload shape alignment (18 Dec 2026)

- Matched the gray receipt file control to its burgundy file-picker button with the shared pill radius. Audited the other nested controls against the input, card and dashboard panel radius tokens.
- Added a browser assertion for both computed radii; receipt upload and axe checks pass on mobile and desktop.

## Bank transfer payments with receipt upload (18 Dec 2026)

- FND-PAY-10, D-034: private pay links (`/pay/INV-...`) show the amount, your bank accounts with copy buttons and the narration to use. The customer uploads a receipt; it waits as "Checking our bank".
- Finance staff get an email, see it in Today's Needs you and in Finance, open the receipt, type the amount that actually arrived and confirm it twice. Only then is it money: invoice balance, Today, reports and (soon) booking confirmation update. Overpayments are capped and flagged. Rejections tell the customer why.
- Admin: Finance (transfers to confirm, recently decided, create a pay link) and Settings, Bank accounts. No account numbers are seeded.
- Migration 1200 and pgTAP 010 (23 checks). Receipts are checked by content, 4 MB max, stored in a private bucket.

## Today view on real data (18 Dec 2026)

- D-033: once connected, the admin home shows only real records: collections, outstanding, new enquiries, overdue replies, won this week, 12 month trend, refunds and payment exceptions to act on, overdue enquiries, enquiries to reply to next, and recent activity. Each staff member sees only their businesses; money only with finance access.
- Refunds can be approved from Needs you (re-auth after 10 minutes). Review buttons now open the record.
- `LIVE_SITE=1` switches off every demo fallback on the live deployment.
- pg queries inside one transaction now run one at a time (parallel calls were deprecated).

## Dashboard redesign (18 Dec 2026)

- D-032: new admin look. Grey canvas, white panels, floating icon rail with tooltips, pill tabs, round header buttons, floating phone tab bar.
- Today: greeting with search, Collections card with business tiles, four KPI cards, interactive 12 month chart (Collections, Bookings, Enquiries; hover or arrow keys), dark weekly card, quick actions, businesses row, Needs you, Next up, Activity. All demo data labelled.
- Enquiries, Settings, Staff, More and placeholders moved onto panels.
- Public e2e no longer waits on YouTube scripts (they hung the load event on slow networks).

## Guest status links (18 Dec 2026)

- FND-ID-02: every Crystal Clean request gets a private 90 day tracking link. /r/CC-XXXXX needs its token; the reference alone, a wrong token, an expired or revoked link all return 404 (D-031).
- Migration 1100 and pgTAP 009. "Track my request" is back on the confirmation.

## Staff invitations and real Crystal Clean intake (18 Dec 2026)

- FND-ID-04: /admin/settings/staff. Invite by role and business, resend, cancel, remove access with a confirm step. Email sent only after the invite commits; failed email cancels it. Link points at the site you are on.
- Migrations 0900 and 1000: safe invite rules, invitable roles from one column, fn_revoke_invite, one live invite per person and role, last owner cannot be removed (D-028, D-029). pgTAP 007, 008.
- CLN-001/002: the request form now creates a real enquiry through crm.fn_intake_enquiry. Without a database it shows a labelled demo reference (D-030). Failures log the error code only.
- Gate: 80 unit, 177 pgTAP, 28 integration, 86 Playwright. Typecheck, lint and secret scan clean.

## Staff sign-in (18 Dec 2026)

- FND-ID-01/04/05/06: sign in, two-step code, two-step setup with QR, forgot and new password, invitation acceptance, no-access screen, sign out.
- Proxy session refresh and 12 hour idle sign-out; requireStaff() gate on every admin page; MFA required for owner, finance, private records and staff managers.
- docs/SUPABASE-SETUP.md lists the dashboard settings to switch it on.
- Gate: 80 unit, 160 pgTAP, 20 integration, 98 Playwright (live sign-in spec waits for Supabase). Typecheck, lint and secret scan clean.

## Admin enquiry inbox (18 Dec 2026)

- FND-CRM-04/06: /admin/enquiries list and detail. Overdue and due-soon timers, status tabs, filters, search, paging, status moves with reasons, assignment, unit-scoped notes, call, WhatsApp and email shortcuts.
- Migration 20261218000700: core.fn_staff_names and crm.fn_assignable_staff (staff names only, to staff only). pgTAP 005.
- Admin "More" tab is now a real menu; admin not-found screen added.
- Gate: 58 unit, 149 pgTAP, 20 integration and concurrency, 70 Playwright. Typecheck, lint and secret scan clean.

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
