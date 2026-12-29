# NTF-EMAILS: designed emails for every scenario, and designed event tickets (D-077)

Source: owner request, 29 Dec 2026; PRD section 15 "Customer messages by channel" (request received, quote sent,
payment receipt, reminder 24 h before, ticket issued with QR) and "every send logs template, version, recipient,
related record and provider ID".

## Done when

- [x] One email catalogue (`src/domain/ntf/emails/`) covers every email the platform sends; every sender uses it
- [x] Each email: status pill, facts table, one outcome-named button, escaped values, https links only, plain-text part, no em dashes
- [x] Customer emails after staff actions sent by the dispatcher (`src/domain/ntf/customer-mail.ts`), once each, logged in `ntf.customer_emails` without personal data, retried up to 3 times
- [x] Reminders: day before bookings and ticket orders, an hour before coaching
- [x] Ticket styles per event (Signature, Blush, Midnight, Porcelain), chosen in the admin event form, audited; ticket page and ticket email match
- [x] QR image route for email clients (`/api/tickets/qr/[token]`)
- [x] Gmail SMTP or Resend; `EMAIL_REPLY_TO`; `check:env` and `setup:auth` know both
- [x] Supabase sign-in emails use the same design (`pnpm setup:auth`)
- [x] Preview of every email at `/design/emails`
- [x] Tests: pgTAP 027 (allowed and denied), unit (every template), integration (dispatcher once-only and retry), e2e (QR route, preview page)
- [ ] Owner connects a provider (`docs/EMAIL-SETUP.md`)
