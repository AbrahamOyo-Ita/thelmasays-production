# Build patterns

How ThelmaSays Business is built. `CLAUDE.md` holds the rules; this file shows how they are applied, with the
files to copy. When in doubt, open the reference file and do what it does.

## 1. Order of work for every feature

1. **Task file** in `docs/tasks/<REQ-ID>.md` (copy an existing one). List the tests that prove it.
2. **Migration** in `supabase/migrations/`: tables, RLS policies, grants, transition functions.
3. **pgTAP** in `supabase/tests/NNN_<name>.test.sql`: allowed cases AND denied cases. Run `pnpm test:db <filter>`.
4. **Domain service** in `src/domain/<module>/`. Integration tests in `tests/integration/` against the real database.
5. **Concurrency test** in `tests/concurrency/` if money, capacity, holds or idempotency are involved.
6. **Server actions / route handlers**, then **UI**, then **e2e** in `tests/e2e/`.
7. **Docs:** tick the task file, add a `docs/CHANGELOG.md` entry, record any decision in `docs/DECISIONS.md`.
8. **Gate:** `pnpm ci` and the relevant Playwright specs green. One Conventional Commit per requirement group.

Tests for money, capacity and privacy are written before the code that makes them pass.

## 2. Database (Postgres 15 on Supabase)

Reference files: `20261218000500_crm.sql` (intake, transitions, notes), `20261218000600_billing.sql` (orders,
invoices, payment intents, webhooks, refunds), `20261218001000_staff_invite_lifecycle.sql`,
`20261218001100_guest_tokens.sql`.

- **Never edit an applied migration.** Every change is a new file named `YYYYMMDDHHMMSS_<snake_name>.sql`. Use the
  timestamp range your handoff brief reserves.
- Every table: `alter table ... enable row level security`, then `revoke all ... from public, anon, authenticated`,
  then grant only what is needed, then policies. The app role never gets `update` on a status column.
- **Writes go through `security definer` functions** with `set search_path = ''` and fully qualified names. Each one
  checks access first with `core.require_permission('<key>', <unit uuid>)` or `core.auth_has_permission(...)`.
  Raise errors with `core.raise_error('<CODE>', '<message for a human>')`. Codes come from `src/lib/db/errors.ts`
  (PRD section 18). Add a new code there if you need one.
- **State machines:** one enum, one `<x>_transitions` table listing allowed moves, one `fn_<aggregate>_transition`
  function. It locks the row (`for update`), checks the move is allowed, updates the status, inserts a
  `<x>_status_history` row and a `core.domain_events` row, all in one transaction. Copy `crm.fn_enquiry_transition`.
- **Domain events** carry IDs and references only. Never names, phones, emails, addresses or free text.
- **Audit:** sensitive actions call `audit.fn_log(action, target_type, target_id, unit_id, metadata_jsonb)`.
- **Idempotency:** functions that create money, bookings, holds or applications take `p_idempotency_key uuid` and
  serialise duplicates with `pg_advisory_xact_lock(hashtextextended('idem:' || p_idempotency_key::text, 0))` before the lookup (D-024).
  Copy `crm.fn_intake_enquiry`.
- **Money:** `bigint` kobo plus `char(3)` currency. Amounts are always read from the invoice, quote or price row on
  the server. A client-sent amount is ignored and logged (see `startCheckout`).
- **Capacity and overlap:** use Postgres constraints, not app checks. Overlaps use an exclusion constraint on
  `tstzrange` (`btree_gist`). Inventory uses row locks plus a check constraint.
- **Anon access** goes only through narrow `security definer` functions in the `core` schema that return the minimum
  fields (see `core.fn_guest_enquiry_status`). Anon has no usage on other schemas.
- **Guest links:** a random 256-bit token, only its SHA-256 hash stored, scoped to one record, 90 days, revocable
  (D-031, `src/lib/guest-token.ts`). Reuse `core.guest_tokens`; extend `record_type` with a new migration.

### pgTAP

Reference: `supabase/tests/008_staff_invite_lifecycle.test.sql`, `009_guest_tokens.test.sql`.
Shim helpers (`supabase/tests/_shim/supabase.sql`): `tests.create_user(email, name)`, `tests.grant_role(user, role_key,
unit_slug)`, `tests.act_as(user, 'aal1'|'aal2')`, `tests.act_as_anon()`, `tests.act_as_service()`, `tests.reset_role()`,
`tests.remember(name, uuid)` / `tests.id(name)`, `tests.unit(slug)`. Wrap each file in `begin; ... rollback;`.
Every new table and function gets at least one denied case (wrong role, wrong unit, anon, other customer).
Capture IDs as the superuser before switching to a role that RLS hides them from.

## 3. Server (TypeScript)

- `src/lib/db/server.ts`: `withTx(actor, fn)` runs one transaction as `authenticated` (with the user's JWT claims),
  `anon` or `service_role`, so RLS applies (D-021). Never use the service actor for a staff action.
- Inside one `withTx`, run queries one after another (`await` each). Never `Promise.all` over the same `tx`:
  pg runs one query per client at a time, warns now and throws in pg 9.
- Demo data appears only when `demoAllowed()` (`src/lib/demo.ts`) is true and nothing is connected. The live site
  sets `LIVE_SITE=1`, so a missing connection shows an error, never fake numbers (D-033).
- `src/lib/db/errors.ts`: throw `DomainError(code, message, fields?)`; convert unknown errors with `fromDatabaseError`.
- `src/lib/auth/staff.ts`: `requireStaff()` at the top of every admin page; `getStaffSession()` in services and
  actions. Modes: `demo` (auth not connected), `live`, `unavailable`, `blocked`.
- `src/lib/http.ts`: route handlers use `requestIdFrom`, `idempotencyKey(request)` (required header on create POSTs)
  and `errorResponse`.
- **Domain services** (`src/domain/<module>/*.ts`) start with `import "server-only"`. They take an actor and plain
  input, and inject side effects (email, payment provider, clock) as parameters so tests can replace them. Commit
  the transaction first, then do the side effect; if it fails, compensate (see `inviteStaff` in
  `src/domain/core/staff-invites.ts`).
- **Repositories with demo and live** (`src/domain/crm/enquiries.ts`): `demo` mode returns a labelled demo repo,
  `live` returns the RLS-backed repo, anything else returns `signed_out`. Demo data lives in TypeScript only, never
  in the database. Demo data must never show when the database is connected.
- **Server actions** (`src/app/admin/(app)/settings/staff/actions.ts`): `"use server"`, parse `FormData` with Zod 4
  (`z.email()`, `z.uuid()`, not the deprecated string methods), return
  `{ ok, message, fields?, at }`, call the domain service, `revalidatePath`, map errors with `fromDatabaseError`.
- **Public forms** (`src/app/(public)/actions.ts`, `submitCleaningRequest`): shared Zod schema with the client,
  always re-validated on the server, an idempotency key from the client, a labelled demo fallback when
  `databaseConfigured()` is false, and logging of the error code only (never personal data).
- **Links in emails** use the request origin (`headers().get("origin")`), not a hard-coded domain.
- **Payments** go through `startCheckout` in `src/domain/fin/payments.ts` and the provider interface in
  `src/domain/fin/providers/`. Tests use the fake provider. Never call Paystack directly from a page.

## 4. UI

### Admin and every dashboard (D-032)

The shell (`src/components/admin/shell.tsx`) gives the grey canvas, icon rail, pill tabs and phone tab bar. Pages
only render content. Add new sections to `src/components/admin/nav.ts` (and an icon to `icons.tsx`).

- Page wrapper: `<div className="pt-3 pb-6 md:pt-5">`; header with `h1` `font-display text-[1.75rem] md:text-[2rem]`
  and a one-line `text-small text-grey-500` subline.
- Content sits on white panels: `Panel`, `PanelTitle`, `IconChip`, `Delta` from
  `src/components/admin/dashboard/panel.tsx`. Charts: `TrendChart` (soft grey bars, one pink highlight, dark value
  tooltip, keyboard arrows, screen-reader table).
- Pills everywhere: segmented tabs `rounded-pill bg-grey-100 p-1` with the active item `bg-grey-950 text-white`;
  primary pill action `bg-pink-300 text-burgundy-900`; secondary `bg-grey-100`.
- Lists: copy `src/app/admin/(app)/enquiries/page.tsx`: cards on phones, a table inside one white panel from `lg`,
  whole-row link via `after:absolute after:inset-0`, filters as a GET form, cursor paging, and an empty state that
  says what to do next.
- Detail pages: copy `src/app/admin/(app)/enquiries/[id]/page.tsx`: two columns from `lg`, panels per topic,
  status badge plus payment badge side by side.
- Every list or detail route ships `loading.tsx` and `error.tsx` and uses the admin `not-found.tsx`.
- Status always shows as `StatusBadge` (dot plus label). Demo screens show `DemoLabel`.
- Admin motion: 200 ms micro-interactions only.

### Customer-facing pages

- Forms: copy `src/components/public/cleaning-request-form.tsx` (steps, local draft, error summary, field errors,
  focus management, outcome-named buttons such as "Pay ₦60,000 deposit").
- Guest pages (status, quote, pay): copy `src/app/r/[reference]/page.tsx`: token required, `referrer: no-referrer`,
  `noindex`, minimal personal data, WhatsApp fallback.
- Use `Button`, `ButtonLink`, `Field`, `Input`, `Select`, `Textarea`, `RadioCard` from `src/components/ui/`.

### Always

- Tokens only (`src/styles/tokens.css`). No one-off colours. Add a token with a decision row if you need one.
- Works at 360, 768, 1280 and 1536 px. 44 px touch targets. Visible focus. axe clean. Reduced-motion safe.
- Copy: second person, short, no em dashes, errors say what happened and what to do next. Money `₦185,000` via
  `formatNaira`. Dates `18 Dec 2026`, times `2:00 PM`, Africa/Lagos, via `src/lib/time.ts`.
- `aria-label` must contain the visible text (axe `label-content-name-mismatch`); for initials or icons, put the
  visible text in `aria-hidden` and the name in `sr-only`.
- `cn()` does not merge Tailwind classes: to override a primitive's class, use the `!` suffix (`rounded-pill!`).

## 5. Tests

| Layer | Where | Copy |
| --- | --- | --- |
| Unit | `tests/unit/*.test.ts` | `enquiry-status.test.ts` (TS mirror of a SQL state table stays in step) |
| Database | `supabase/tests/*.test.sql` | `009_guest_tokens.test.sql` |
| Integration | `tests/integration/*.test.ts` (`pnpm test:integration`) | `staff-invites.test.ts`, `cleaning-intake.test.ts`; helpers in `helpers.ts` |
| Concurrency | `tests/concurrency/*.test.ts` | `payments.concurrency.test.ts` (parallel duplicates, exactly one winner) |
| E2E | `tests/e2e/*.spec.ts` | `admin-enquiries.spec.ts` (demo mode, axe, both projects), `cleaning-request.spec.ts` |

E2E runs against `pnpm build && pnpm start` in demo mode (no `DATABASE_URL`). Mobile and desktop projects share one
server, so tests that change demo state must not collide. Block third-party hosts with `context.route` when they
are not under test. Before `pnpm typecheck`, delete `.next/dev/types` if a dev server left stale types.

## 6. Done means

- `pnpm ci` green (typecheck, lint, unit, pgTAP, integration, contrast, build, secret scan) and the Playwright specs
  for what you touched green.
- Task file ticked, CHANGELOG entry, decisions recorded.
- Commit: `feat(CLN-004): quotation builder` style, one requirement group per commit, body explains why.
- Never commit `.env*`, `.claude/`, or secrets. Never weaken a test to make it pass: fix the code or record why.

## Taking payment (bank transfer, D-034)

- Any flow that ends in "pay" issues an invoice, then a pay link: `issuePayLink` in `src/domain/fin/bank-transfers.ts` returns `/pay/INV-...?t=...`. Show it in the confirmation and email it. Never build a second payment screen.
- Money only exists after staff approve: read `fin.payment_allocations` / `fin.invoice_balance`, never `fin.bank_transfers`, to decide whether something is paid (for example to confirm a booking).
- Files go through `getFileStore()` in `src/lib/storage.ts` (private bucket, signed URLs) and a route handler, never a server action body. Check content with `sniffReceipt`-style magic bytes.

## Audit and notifications for new modules

- Every new `<thing>_status_history` table gets the audit trigger from migration 1500:
  `create trigger x_status_audit after insert on <schema>.<thing>_status_history for each row execute function audit.tg_status_history('<thing>', '<thing>', '<thing>_id', '<schema>.<things>');`
- Alerts are data: insert rows into `ntf.rules` for the events your module emits (no names or amounts in title or body; `{unit}`, `{reference}`, `{id}` placeholders). Call `kickNotifications()` after a server action that emits events.
- Staff who must read customers for your module get their own RLS policy on `crm.customers` through a security definer helper (see `ops.auth_can_read_registrant`). Never replace `crm.auth_can_read_customer`.
