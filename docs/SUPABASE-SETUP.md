# Supabase setup for staff sign-in

Do this once the project exists (OPEN-QUESTIONS Q2). Everything in code is ready; these are dashboard settings.

## Environment (Vercel, per environment)

| Variable | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project settings, API | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project settings, API keys (publishable) | Public |
| `DATABASE_URL` | Connect, Transaction pooler (port 6543) | Server only. Role `postgres` so `SET LOCAL ROLE authenticated` works (D-021) |
| `SUPABASE_SERVICE_ROLE_KEY` | API keys (secret) | Server only. Not used by sign-in |
| `RESEND_API_KEY` | resend.com, API keys | Server only. Sends staff invitations |
| `EMAIL_FROM` | A verified Resend sender, like `ThelmaSays <team@yourdomain>` | Server only |
| `LIVE_SITE` | Set to `1` on the deployment real customers use. Leave unset on staging | Turns off every demo fallback (D-033) |

Apply migrations: `supabase db push` (or paste `supabase/migrations/*.sql` in order). Do not apply `supabase/tests/_shim`.

## Storage

Create one **private** bucket named `private-files` (Storage, New bucket, Public off). Receipts are saved under
`receipts/` with the service role key and shown to staff through 5 minute signed links. Uploads are capped at 4 MB.

## Authentication settings

- **Sign-ups:** keep email sign-up on (invited staff create their account through `/admin/invite`). Turn off every provider we do not use.
- **Email confirmation:** on.
- **Password:** minimum 10 characters; turn on leaked-password protection (FND-ID-01).
- **MFA:** enable TOTP (FND-ID-05). Leave phone MFA off.
- **Sessions (FND-ID-06):** inactivity timeout 12 hours if the plan allows; the app also signs admin users out after 12 idle hours (`ts_admin_active` cookie). Customer portal sessions: time-box 30 days.
- **JWT signing keys:** use asymmetric keys so `getClaims()` verifies locally.
- **Rate limits:** keep the defaults or lower; sign-in attempts are also limited per IP by Supabase.

## URL configuration

- Site URL: the production domain.
- Redirect URLs: `https://<domain>/admin/auth/confirm`, `https://<staging>/admin/auth/confirm`, `http://localhost:3000/admin/auth/confirm`.

## Email templates (link to our confirm route, works on any device)

- Reset password: `{{ .SiteURL }}/admin/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/admin/sign-in/new-password`
- Confirm sign-up: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup` (RedirectTo already carries `?next=/admin/invite?token=...`)
- Sender: Resend SMTP, from `ThelmaSays <no-reply@thelmasays.com>`.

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
