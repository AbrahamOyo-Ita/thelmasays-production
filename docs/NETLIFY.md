# Hosting on Netlify (D-079)

Netlify builds the site from GitHub on every push to `main` and runs pages, Server Actions and API routes as functions.
`netlify.toml` holds the build settings. Scheduled jobs run from Supabase Cron, so nothing extra is needed on Netlify.

## 1. Create the site (5 minutes)

1. Sign in at app.netlify.com with GitHub.
2. **Add new project**, **Import an existing project**, **GitHub**, then choose `thelmasays-production`.
3. Branch `main`. Netlify reads the build command (`pnpm build`) and the output folder from `netlify.toml`. Leave them.
4. Before the first deploy, open **Environment variables** and **Import from a .env file**. Paste the contents of
   `.env.netlify`, which is in the project folder on this Mac. It is never committed. Then deploy.
5. When the deploy is done, copy the site address, for example `https://thelmasays.netlify.app`. You can rename the
   site under **Site configuration**, **Change site name**.

## 2. Tell everything the address

1. In Netlify, set `NEXT_PUBLIC_SITE_URL` to the address and redeploy (**Deploys**, **Trigger deploy**).
2. Supabase sign-in links: put the same address in `AUTH_SITE_URL` in `.env` on this Mac (keep `NEXT_PUBLIC_SITE_URL` at
   `http://localhost:3000` there for local work), then run `pnpm setup:auth`.
3. Scheduled jobs: save the address in Supabase Vault as `ts_site_url` (SQL editor):

   ```sql
   select vault.create_secret('https://YOUR-SITE.netlify.app', 'ts_site_url');
   -- later, to change it:
   -- select vault.update_secret((select id from vault.secrets where name = 'ts_site_url'), 'https://NEW-ADDRESS');
   ```

   The jobs are already scheduled (`ts-notifications` every minute, `ts-payments` every 15 minutes, `ts-quotes` hourly,
   `ts-digest` at 7:00 AM Lagos). They do nothing until `ts_site_url` exists. They read the cron secret from Vault
   (`ts_cron_secret`), which must match `CRON_SECRET` on Netlify.

## Variables

Everything in `.env.example`, with these production values:

| Variable | Netlify value |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | the Netlify address (or the domain later) |
| `LIVE_SITE` | `1`: nothing ever falls back to demo content |
| `PAYMENTS_PROVIDER`, `STAGING_NOINDEX` | not set |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET` | the live key and signing secret (`PAYSTACK-SETUP.md`). `PAYSTACK_ALLOW_TEST` not set |
| `SMTP_PASS` | the Google app password (`EMAIL-SETUP.md`) |
| `SUPABASE_ACCESS_TOKEN`, `DIRECT_URL` | not set: only scripts on this Mac use them |

## Limits worth knowing

- One request can carry about 6 MB, so chat files are capped at 5 MB and receipts and CVs at 4 to 5 MB.
- The free plan has a monthly allowance for function calls. Chat checks for new messages every 3 seconds only while a
  chat is active, and every 30 seconds when idle. Check **Usage** in Netlify after the first busy week.
- A custom domain: **Domain management**, **Add a domain**. Then update `NEXT_PUBLIC_SITE_URL` in Netlify, `AUTH_SITE_URL` in `.env`, `ts_site_url` and run
  `pnpm setup:auth` again.
