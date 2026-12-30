# Connecting email

Every email is built and designed (D-077). Until a provider is connected, no email is sent. Emails that follow a
staff action in the last 48 hours (quotes, confirmations, refunds and the rest) still go out on the first run after
you connect one; confirmations sent straight from a form are skipped while no provider is connected.

Pick one provider. You can switch later by changing environment variables only.

## Option A: Gmail, no domain needed

Best while there is no domain. Gmail allows about 500 emails a day from a normal account, which is plenty to start.

1. Create a Google account for the business, for example `thelmasaysproductions@gmail.com`. Do not use a personal inbox.
2. Turn on 2-Step Verification: myaccount.google.com, Security, 2-Step Verification.
3. Create an app password: myaccount.google.com/apppasswords, name it "ThelmaSays website". Copy the 16 letters.
4. In Vercel, Project, Settings, Environment Variables (Production and Preview), add:

   | Variable | Value |
   | --- | --- |
   | `EMAIL_FROM` | `ThelmaSays <thelmasaysproductions@gmail.com>` (must be the same Gmail address) |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | `thelmasaysproductions@gmail.com` |
   | `SMTP_PASS` | the 16-letter app password |
   | `EMAIL_REPLY_TO` | optional: where customer replies go, if not the Gmail inbox |

5. Redeploy. Then put the same values in your local `.env` and run `pnpm setup:auth`, so Supabase sends the sign-in
   emails (confirm email, reset password) through the same account, with the same design.

## Option B: Resend, once the domain is bought

Best for the long run: emails come from `@thelmasays.com` and land in the inbox more reliably.

1. resend.com, Domains, add `thelmasays.com`. Copy the SPF, DKIM and return-path records to the domain registrar.
   Wait for Verified.
2. resend.com, API keys, create a key with sending access.
3. In Vercel set `EMAIL_FROM` to `ThelmaSays <hello@thelmasays.com>`, `RESEND_API_KEY` to the key, and remove the
   four `SMTP_` variables (SMTP wins when both are set). Redeploy and run `pnpm setup:auth` again.

## Check it works

- `vercel env pull .env.production.local && pnpm check:env .env.production.local` shows `✓ Email provider`.
  Delete the file afterwards.
- Request a clean on the live site with your own email. The confirmation arrives within a minute.
- In the admin, send that request a quote. The quote email arrives within a minute or two (the dispatcher runs every
  minute from Supabase Cron).
- Compare what arrived with `/design/emails`, which shows every email with sample data.
- Ask for a password reset from the sign-in page. The reset email has the same design.

## What sends what

| When | Sent by |
| --- | --- |
| A form is submitted (requests, applications, tickets, vendor stalls, newsletter) | The form, straight away |
| A card payment clears, a transfer is uploaded, approved or rejected | The payment code, straight away |
| Staff act (quote sent, booking confirmed, moved, cancelled or completed, refunds, certificates, hiring stages, employer decisions, milestone invoices) | The dispatcher, within a minute (`src/domain/ntf/customer-mail.ts`) |
| The day before a booking or an event, an hour before coaching | The dispatcher |
| Staff invitations, receipts to check, the morning update | The admin code and the notification worker |

Every dispatcher email is logged in `ntf.customer_emails` with its template, the record it is about, its status and
the provider's message ID. The log never holds an address or a name.
