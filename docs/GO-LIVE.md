# Go-live checklist

The order to follow once the production Supabase project exists. Details for each Supabase step are in
`SUPABASE-SETUP.md`. Tick each line as you go.

## 1. Database
- [x] Create the Supabase project in the region closest to Nigeria (eu-west or eu-central)
- [x] Apply every migration in `supabase/migrations` in order (`supabase db push`), never edited after applying
- [ ] Run `pnpm test:db` against a fresh local copy first: all pgTAP files pass
- [ ] Apply `20261230000000_messages.sql` (website chat, D-078) once it is merged
- [x] Storage: bucket `private-files` (private) and bucket `public-media` (public, images only, 4 MB)
- [x] Auth: sign-in rules, two-step sign-in, Site URL and redirect URLs (`pnpm setup:auth`, 29 Dec 2026)
- [ ] Auth: designed email templates. Supabase's free plan accepts them only after an email provider is connected, so run `pnpm setup:auth` again then
- [x] Cron: Supabase Cron jobs `ts-notifications`, `ts-payments`, `ts-quotes`, `ts-digest` (D-079). They start once `ts_site_url` is in Vault (`NETLIFY.md`)

## 2. Netlify environment (Production, see `NETLIFY.md`)
- [ ] Every variable in `.env.example` set, including `NEXT_PUBLIC_CONTACT_EMAIL` and `NEXT_PUBLIC_WHATSAPP` (D-078); `LIVE_SITE=1`; `STAGING_NOINDEX` unset; `PAYMENTS_PROVIDER` unset
- [ ] `vercel env pull .env.production.local` then `pnpm check:env .env.production.local` shows no ✗ (delete the file afterwards)
- [ ] Apply `20270102000000_card_payments.sql` before deploying card payments (D-082)
- [ ] Paystack live key, webhook signing secret and webhook URL, as in `PAYSTACK-SETUP.md`
- [ ] Email provider connected as in `EMAIL-SETUP.md` (Gmail SMTP now, or Resend once the domain is verified), then `pnpm setup:auth` so Supabase sends with it too
- [ ] Send one of each email to yourself: request a clean, send it a quote, book a free ticket, and check `/design/emails` against what arrived

## 2a. Domain
- [ ] Buy `thelmasays.com`. On 29 Dec 2026 it was not registered. Resend can only verify a domain the business owns; until then use Gmail (`EMAIL-SETUP.md`, option A)
- [ ] Netlify, Domain management: add `thelmasays.com` and `www.thelmasays.com` (redirect www to the apex, or the reverse; pick one)
- [ ] At the domain registrar, add the DNS records Netlify shows (an A record for the apex, a CNAME for www). HTTPS is issued automatically
- [ ] Set `NEXT_PUBLIC_SITE_URL=https://thelmasays.com` (no trailing slash) and redeploy, so emails, pay links and the sitemap use the domain
- [ ] Supabase, Authentication, URL configuration: Site URL and redirect URLs on the new domain (SUPABASE-SETUP)
- [ ] Paystack webhook URL updated to the domain
- [ ] Resend: add the domain, copy its SPF, DKIM and return-path records to the registrar, wait for Verified, then set `EMAIL_FROM`
- [ ] Rate limits (D-060) read the visitor address from `x-nf-client-connection-ip` (Netlify) or `x-real-ip` (Vercel). If another proxy or CDN is ever put in front, make sure it overwrites these and `x-forwarded-for`

## 2b. Analytics and monitoring (D-073)
- [ ] Analytics: Vercel Web Analytics only runs on Vercel. On Netlify, add Netlify Analytics or leave it off for now
- [ ] Real-visitor speed: Vercel Speed Insights only runs on Vercel; Lighthouse CI still checks every pull request
- [x] Sentry project created: `thr3creates/thelmasays-production` (EU region)
- [ ] Sentry on Netlify: set `SENTRY_DSN` (Production and Preview) and `SENTRY_AUTH_TOKEN` (build time, an organization token from Sentry, Settings, Auth Tokens), then redeploy. Errors, traces (1 in 10 requests), warnings and failed background jobs report there, scrubbed of personal data
- [ ] Sentry, project settings, Security and Privacy: turn on "Prevent Storing of IP Addresses" as a second safeguard

## 3. People
- [ ] First owner account (SUPABASE-SETUP "First owner account"), two-step sign-in on
- [ ] Invite staff from `/admin/settings`: business managers, content editor and publisher, events and door staff
- [ ] Owner sets the bank account shown on pay pages (`/admin/settings/bank-accounts`). HerHaven events already use the ThelmaSays Productions Ecobank account (Q21)

## 4. Content
- [ ] Thelma's approved bio, portraits (`public/images/thelma/`), unit logos, service descriptions
- [ ] Policies reviewed by a Nigerian lawyer, then linked in the footer
- [ ] First articles written in `/admin/content` and published
- [ ] Real events, ticket types and HerHaven programmes created; the demo ones never exist in production
- [ ] Vision Board Picnic (D-065): the migration creates it, published, with the ThelmaSays Productions Ecobank account. In Admin, Events, set its real start and end time and capacity (Q20), then open `/herhaven/vision-board-picnic` and check the page, a test registration and its pay link
- [ ] Reprint or re-share the picnic flyer with a QR code pointing at `https://<domain>/herhaven/vision-board-picnic` (the current code does not scan)

## 5. Checks on the live URL
- [ ] `GET /api/health` returns `{"status":"ok","db":"ok"}`
- [ ] No "Demo content" label anywhere (`tests/e2e/admin-auth-live.spec.ts` with the live test account)
- [ ] A ₦100 test payment by transfer and by card, approved, receipted, then refunded
- [ ] A free ticket registration, its QR scanned at `/admin/events/<id>/check-in`
- [ ] Lighthouse mobile on `/`, `/insights`, `/services/crystal-clean`: Performance 90+, the rest 100
- [ ] `robots.txt` allows the site; `sitemap.xml` lists published articles; Search Console verified
- [ ] Uptime monitor on `/api/health` every 5 minutes

## 6. Code
- [x] Merge the Codex branches (Phase A Crystal Clean bookings, Phase B calendar and coaching) and run `pnpm ci`
- [x] Merge the redesign (PR #5) and the CMS media work (PR #4) into `main`
- [ ] Connect the GitHub repo in Netlify (`NETLIFY.md`); production deploys from `main` on every push
