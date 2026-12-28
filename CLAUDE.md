# ThelmaSays Business: engineering rules

Spec: `docs/PRD.md` (requirement IDs, state machines, data model, API conventions).
Design direction: this file plus `docs/DECISIONS.md` (D-002 replaces PRD section 20 colours and type).
Build from task files in `docs/tasks/<REQ-ID>.md`, never from chat. Tick the task file when done.

## Stack

Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4 (tokens in CSS `@theme`),
Radix primitives, Zod, React Hook Form, Supabase (Postgres 15, Auth, Storage, Queues, Cron, Realtime),
Paystack (behind a provider interface), Resend + React Email, web-push (VAPID), Sentry,
Vitest, Playwright + axe-core, pgTAP, Lighthouse CI, Vercel. Package manager: pnpm.

Motion: native scrolling (no smooth-scroll library, D-067), Motion (`motion/react`) for component and page motion,
no GSAP or pinned scrolling on the public site (D-068). No other animation libraries.

## Folder layout

```
src/
  app/
    (public)/            public site: /, /about, /work-with-thelma, /services/..., /herhaven, /jobs, /insights
    (portal)/            customer, candidate, employer portals (one login)
    admin/               admin web app + PWA (scope /admin/)
    design/              living design system (noindex)
    api/                 Route Handlers: webhooks, uploads, guest status, push, public reads ONLY
    r/[reference]/       guest status short link (needs signed token)
  components/
    ui/                  design-system primitives (Button, Input, Badge, ...)
    motion/              motion primitives (Reveal, SplitText, Magnetic, Marquee, ...)
    public/              public-site sections
    admin/               admin shell and widgets
  domain/<module>/       domain services: core, crm, ops, rec, evt, fin, ntf, cms, audit
  lib/                   pure helpers: money, phone, time, refs, seo, env
  content/               Sprint 0 demo content (typed, labelled demo)
supabase/
  migrations/            timestamped SQL, never edited once applied
  tests/                 pgTAP, one file per schema + RLS denied cases
scripts/                 CI checks (contrast, secret leak, invariants)
tests/
  unit/ integration/ concurrency/ e2e/
docs/                    PRD, tasks, DECISIONS, OPEN-QUESTIONS, SEO, CHANGELOG
```

Postgres schemas: core, crm, ops, rec, evt, fin, ntf, cms, audit, rpt.

## Naming

- Files: kebab-case. Components: PascalCase exports. Hooks: `useThing`.
- SQL: snake_case. Transition functions `fn_<aggregate>_transition`. Views end in a noun (`fin.invoice_balance`).
- Money fields end in `_kobo` (SQL) or `Kobo` (TS). Times end in `_at` / `At`.
- Error codes SCREAMING_SNAKE from the PRD section 18 catalogue.
- References: `CC-7K3Q9`, `CO-`, `EN-`, `PR-`, `RQ-`, `HH-`, `TK-`, `INV-2026-000123`, `PAY-`.
- Analytics events: `object_action` snake case, no PII.
- Commits: Conventional Commits with requirement IDs, for example `feat(CLN-004): quotation builder`.

## Non-negotiables

1. **Money is bigint kobo** plus `char(3)` currency (default NGN). Never floats, never numeric in payloads. Format only at the edge: `₦185,000`.
2. **Never trust a client amount.** The server reads amounts from invoices. A client-sent amount is ignored and logged.
3. **RLS on every table.** No table ships without policies and pgTAP tests for allowed AND denied cases.
4. **Status changes only through transition functions** (`fn_*_transition`). Each writes a history row and a `core.domain_events` row in the same transaction. The app role has no direct UPDATE on status columns.
5. Event payloads carry IDs and references only. No names, emails, phones or private text.
6. Paystack webhooks: verify signature, insert `fin.webhook_receipts` (dedupe), call Verify Transaction, then allocate in one transaction.
7. Service role key and VAPID private key never reach the client. `scripts/check-client-secrets.mjs` runs in CI.
8. Tests for money, capacity and privacy are written before the feature. The concurrency suite runs on every PR.
9. Never edit an applied migration. New change, new migration.
10. Idempotency-Key on every POST that creates money, inventory, bookings or applications.
11. TypeScript strict. No `any` without a comment saying why.
12. Nothing invented: no fake prices, credentials or testimonials presented as real. Demo data carries a visible "Demo content" label.

## Copy

- Short, confident, second person. Buttons name the outcome ("Request my clean", "Pay ₦60,000 deposit").
- **No em dashes in UI copy.** Use a full stop, comma or colon.
- Errors say what happened and what to do next.
- Dates `18 Dec 2026`, times `2:00 PM`, Africa/Lagos.

## Design tokens (summary; source in `src/styles/tokens.css`)

Colour (80% white/grey, 15% burgundy, 5% pink):
white #FFFFFF, porcelain #FAF8F9, pink-50 #FFF4F7, pink-100 #FBE3EB, pink-300 #F2A7C0,
pink-500 #E05A8A (large text and accents only), burgundy-500 #8E2A47, burgundy-700 #6D1A33,
burgundy-900 #3F0B1C, grey-950 #111113 (body), grey-700 #3A3A3F, grey-500 #6E6E75,
grey-300 #C9C9CF, grey-200 #E6E6EA, grey-100 #F3F3F5.
Status (admin): success, warning, danger, info, neutral. Always dot plus label.
Text pairs are checked by `scripts/check-contrast.mjs` (4.5:1, or 3:1 at 24 px and up).

Type: Fraunces (display, headings, italic emphasis) + Manrope (body, UI). Body 17 px public, 16 px admin.
Hero 56 px mobile up to 160 px desktop. Tabular numerals for money.

Layout: 12 columns, max 1280 px, section gaps 72 to 96 px mobile, 120 to 200 px desktop.
Radius: 6 inputs/buttons, 12 cards, 24 imagery, 999 badges. Touch targets 44 px minimum.
Breakpoints: 360, 768, 1024, 1280, 1536.

## Motion rules

- Durations: 200 micro, 450 standard, 800 reveal, 1200 intro (ms).
- Ease: `cubic-bezier(0.22,1,0.36,1)` default; `cubic-bezier(0.65,0,0.35,1)` scrubbed.
- Animate only transform, opacity and clip-path.
- `prefers-reduced-motion`: no smooth scroll, parallax, pinning, marquee or page wipes. Everything works with no animation.
- Never hide the LCP element. Hero headline text renders in first paint, then animates.
- GSAP is lazy-loaded and only on pages that pin or scrub.
- Admin: micro-interactions up to 200 ms only. Calm and fast.

## Definition of done

- Uses tokens only. No one-off colours or spacing.
- Works at 360, 768, 1280, 1536 px.
- Keyboard navigable, visible focus, axe clean, reduced-motion safe.
- Loading, empty, error and success states designed.
- Copy follows the rules above.
- Lighthouse mobile on public pages: Performance 90+, Accessibility 100, SEO 100, Best Practices 100.
- `pnpm typecheck && pnpm lint && pnpm test` green. Task file ticked. Conventional commit with the requirement ID.
