# Supabase setup for staff sign-in

Do this once the project exists (OPEN-QUESTIONS Q2). Everything in code is ready; these are dashboard settings.

## Environment (Vercel, per environment)

| Variable | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project settings, API | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project settings, API keys (publishable) | Public |
| `DATABASE_URL` | Connect, Transaction pooler (port 6543) | Server only. Role `postgres` so `SET LOCAL ROLE authenticated` works (D-021) |
| `SUPABASE_SERVICE_ROLE_KEY` | API keys (secret) | Server only. Not used by sign-in |
| `EMAIL_FROM`, `EMAIL_REPLY_TO` | The sender, like `ThelmaSays <thelmasays.team@gmail.com>` | Server only. See `EMAIL-SETUP.md` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` or `RESEND_API_KEY` | Gmail app password, or resend.com API keys | Server only. One provider is enough (D-077) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Generate once: `npx web-push generate-vapid-keys` | Push alerts. The private key is server only |
| `CRON_SECRET` | Any long random string | Vercel Cron and Supabase Cron send it as `Authorization: Bearer ...` |
| `SENTRY_DSN` | sentry.io, project settings, Client keys | Optional. Background failures alert the technical admin (NTF-012) |
| `LIVE_SITE` | Set to `1` on the deployment real customers use. Leave unset on staging | Turns off every demo fallback (D-033) |

Apply migrations: `supabase db push` (or paste `supabase/migrations/*.sql` in order). Do not apply `supabase/tests/_shim`.

## Notifications worker (every minute)

Vercel runs the 7:00 AM digest (`vercel.json`). The every-minute worker runs from Supabase Cron. In the SQL editor,
enable `pg_cron` and `pg_net`, then (replace the URL and secret):

```sql
select cron.schedule('notifications', '* * * * *', $$
  select net.http_get(url := 'https://YOUR-SITE/api/cron/notifications',
                      headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'))
$$);
```

Actions that create alerts also start the worker straight away, so the cron is the safety net.

## Storage

Create one **private** bucket named `private-files` (Storage, New bucket, Public off). Receipts are saved under
`receipts/` with the service role key and shown to staff through 5 minute signed links. Uploads are capped at 4 MB.

Create a second bucket named `public-media` with **Public on** (D-045). Article covers are saved under `articles/` with random
names by the service role only; the site serves them through `/api/media/...` with a one-year cache. Set the bucket's
allowed MIME types to `image/jpeg, image/png, image/webp, image/avif, video/mp4, video/webm` and its file size limit to
200 MB. The project-wide Storage upload limit must also allow 200 MB for direct video uploads. The app still caps
article covers at 4 MB and media library images at 15 MB.

## Authentication settings

`pnpm setup:auth --check` shows what differs from the list below; `pnpm setup:auth` applies it, with the URLs and email
templates. It needs `SUPABASE_ACCESS_TOKEN` in `.env` (supabase.com, Account, Access tokens). Remove the token afterwards.

- **Sign-ups:** keep email sign-up on (invited staff create their account through `/admin/invite`). Turn off every provider we do not use.
- **Email confirmation:** on.
- **Password:** minimum 10 characters; turn on leaked-password protection (FND-ID-01).
- **MFA:** enable TOTP (FND-ID-05). Leave phone MFA off.
- **Sessions (FND-ID-06):** inactivity timeout 12 hours if the plan allows; the app also signs admin users out after 12 idle hours (`ts_admin_active` cookie). Customer portal sessions: time-box 30 days.
- **JWT signing keys:** use asymmetric keys so `getClaims()` verifies locally.
- **Rate limits:** keep the defaults or lower; sign-in attempts are also limited per IP by Supabase.

## URL configuration

- Site URL: the production domain.
- Redirect URLs, for the domain, staging and `http://localhost:3000`: `<origin>/admin/auth/confirm**` and `<origin>/account/auth/confirm**`. The `**` matters: the links carry `?next=`.

## Email templates (link to our confirm route, works on any device)

- Reset password: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery` (RedirectTo carries the staff or customer page, so one template serves both)
- Confirm sign-up: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup` (RedirectTo already carries `?next=/admin/invite?token=...`)
- Sender: the same provider as the app (`pnpm setup:auth` sets it from `.env`: SMTP, such as Gmail, or Resend SMTP).
- Design: `pnpm setup:auth` uploads both templates with the shared email design (`src/lib/auth-email-content.ts`).

## First owner account

1. Create the owner user in Authentication, Users (invite by email).
2. In SQL: `insert into core.staff_memberships (user_id, role_id) select '<user id>', id from core.roles where key = 'owner';`
3. The owner signs in and is taken straight to two-step setup.

## Lost authenticator (FND-ID-05)

Owner or technical admin removes the factor in Authentication, Users, then records it:
`select audit.fn_log('auth.mfa_reset', 'user', '<user id>', null, '{"reason":"lost phone"}');`
The person sets up a new authenticator at their next sign-in.

## Live test account

Create a unit manager (no MFA duties) for `tests/e2e/admin-auth-live.spec.ts` and run it with
`BASE_URL=https://<staging> E2E_STAFF_EMAIL=... E2E_STAFF_PASSWORD=... pnpm test:e2e tests/e2e/admin-auth-live.spec.ts`.
