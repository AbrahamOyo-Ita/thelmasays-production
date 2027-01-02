# Card payments with Paystack (D-082)

Customers pay by card, USSD or bank transfer on Paystack's page. Payments confirm themselves: tickets, seats and
bookings are issued without staff doing anything. Bank transfer with an uploaded receipt keeps working beside it.
Without a key, the site takes bank transfers only.

## 1. In Thelma's Paystack account

1. Finish business verification (Compliance). Live keys work only on an activated account.
2. **Settings, API Configuration**, live mode. Save the two URLs only once `thelmasays.com` is bought and opens this site
   (`GO-LIVE.md`, 2a). Before that, payment notices would be lost, or reach whoever registers the name:
   - **Live Webhook URL**: `https://thelmasays.com/api/webhooks/paystack`
   - **Live Callback URL**: `https://thelmasays.com/payments/return`
3. Copy the **live secret key** (`sk_live_...`). The public key is not used.
4. Under **Webhook Signing Secrets**, generate one and copy it (`whsec_...`). Recommended: Paystack is retiring the older
   signature that uses the secret key. The site accepts both.
5. In the fee settings, keep fees **paid by the business**. If customers pay the fee, the amount Paystack reports can
   differ from the invoice, and the payment waits in Finance, "Payments to check".

Anyone with the secret key can move money. Never send it by email or WhatsApp, or paste it in a chat or a document.

If the account already has a webhook URL, another system is using it. Do not replace it before checking.

## 2. On Netlify

Apply `supabase/migrations/20270102000000_card_payments.sql` to the database **before** deploying this code.

| Variable | Value |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | `sk_live_...` (mark it as secret) |
| `PAYSTACK_WEBHOOK_SECRET` | `whsec_...` (mark it as secret) |
| `PAYSTACK_ALLOW_TEST` | not set |

Redeploy, then open Admin, Finance: **Online payments** shows **On**.

## 3. Check it

1. Create a ₦100 invoice, open its pay link and pay with a real card.
2. The page says "Payment confirmed", Finance lists it and the receipt email arrives.
3. In Paystack, the webhook for that payment shows a 200 response.
4. Request a refund and approve it. Its status reaches "succeeded" once Paystack has processed it.

## Trying it with test keys

On your computer, put `sk_test_...` in `.env`. That file may point at the live database, so use a separate project or
expect real records. On the live site a test key is refused, because Paystack's test cards are public and would buy real
tickets. `PAYSTACK_ALLOW_TEST=1` lifts this for a supervised demo; pages then say "Test mode". Remove it straight after
and cancel anything bought with it.

## How it stays safe

- The amount comes from the invoice. An amount sent by the browser is ignored and logged.
- A webhook only says "look at this reference". The facts come from Paystack's Verify Transaction.
- A repeated webhook, the return page and the 15 minute job can all run at once: the payment counts once.
- A lost webhook is found by the 15 minute job, for 48 hours, also after a declined card or an expired checkout.
- Paying twice, a wrong amount or a cancelled invoice goes to "Payments to check". Nothing is fulfilled on a guess.
- Approved refunds go to Paystack with our own reference, so a retry cannot refund twice.
- A lost chargeback comes off the invoice as a completed refund.

## When something looks wrong

| What you see | What to do |
| --- | --- |
| Online payments: Off | The key is missing, malformed, or a test key. The function log says which |
| Webhooks return 401 | The secret key or signing secret on Netlify belongs to another account or mode |
| Webhooks return 503 | No usable key is set |
| A refund "needs bank details" | Open Refunds in Paystack and add the customer's account |
| "Payments to check" | Each line says what to do. Refund from the Paystack dashboard |
