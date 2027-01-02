import "server-only";
import { DomainError } from "@/lib/db/errors";
import { kobo, withTx, type Actor } from "@/lib/db/server";
import { ProviderError, type PaymentProvider, type RefundResult } from "./providers/types";
import { alertTech } from "@/lib/alert";
import { emailConfigured, sendEmail, type SendEmail } from "@/lib/email";
import { guestInvoicePath, newGuestToken } from "@/lib/guest-token";
import { formatNaira } from "@/lib/money";
import { site } from "@/lib/site";
import { paymentReceived, sendConfirmation } from "@/domain/ntf/confirmations";

export type CheckoutResult = { intentId: string; reference: string; authorizationUrl: string; amountKobo: bigint; currency: string; expiresAt: string };

type IntentRow = {
  intent_id: string;
  reference: string;
  amount_kobo: string;
  currency: string;
  expires_at: Date;
  status: string;
  authorization_url: string | null;
  reused: boolean;
};

const CHANNELS = { card: ["card"], bank_transfer: ["bank_transfer"], ussd: ["ussd"], bank: ["bank"] } as const;
export type Channel = keyof typeof CHANNELS;

/**
 * FND-PAY-03: start checkout for an invoice. The amount is read from the invoice inside Postgres.
 * A client-sent amount is never used; when one is sent it is recorded as an exception for review.
 */
export async function startCheckout(args: {
  actor: Actor;
  provider: PaymentProvider;
  invoiceId: string;
  channel?: Channel;
  idempotencyKey: string;
  callbackUrl: string;
  clientSentAmount?: unknown;
  requestId?: string;
}): Promise<CheckoutResult> {
  const { actor, provider, invoiceId, channel, idempotencyKey, requestId } = args;

  if (args.clientSentAmount !== undefined) {
    await withTx({ kind: "service" }, (tx) =>
      tx.query(
        `insert into fin.payment_exceptions (kind, business_unit_id, received_amount_kobo, status, resolution)
         select 'client_amount_ignored', i.business_unit_id, $2, 'resolved', 'Ignored automatically' from fin.invoices i where i.id = $1`,
        [invoiceId, Number.isSafeInteger(Number(args.clientSentAmount)) ? Number(args.clientSentAmount) : null],
      ),
    ).catch(() => {});
  }

  const intent = await withTx(
    actor,
    async (tx) => {
      const { rows } = await tx.query<IntentRow>("select * from fin.fn_create_payment_intent($1, $2, $3, $4)", [
        invoiceId,
        provider.name,
        channel ?? null,
        idempotencyKey,
      ]);
      return rows[0]!;
    },
    { requestId },
  );

  const result = (url: string): CheckoutResult => ({
    intentId: intent.intent_id,
    reference: intent.reference,
    authorizationUrl: url,
    amountKobo: kobo(intent.amount_kobo),
    currency: intent.currency,
    expiresAt: intent.expires_at.toISOString(),
  });

  if (intent.status === "pending" && intent.authorization_url) return result(intent.authorization_url);

  const contact = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ email: string | null; order_id: string; unit: string }>(
      `select c.email, i.order_id, u.slug as unit from fin.invoices i
       join crm.customers c on c.id = i.customer_id join core.business_units u on u.id = i.business_unit_id where i.id = $1`,
      [invoiceId],
    );
    return rows[0]!;
  });

  let init;
  try {
    init = await provider.initialize({
      reference: intent.reference,
      amountKobo: kobo(intent.amount_kobo),
      currency: intent.currency,
      // Paystack requires an email. Customers who gave only a phone get a non-deliverable alias (D-022).
      email: contact.email ?? `${intent.reference.toLowerCase()}@pay.thelmasays.invalid`,
      callbackUrl: args.callbackUrl,
      channels: channel ? [...CHANNELS[channel]] : undefined,
      metadata: { invoice_id: invoiceId, order_id: contact.order_id, unit: contact.unit, intent_id: intent.intent_id },
    });
  } catch (error) {
    // A parallel request may have initialised the same reference first.
    const again = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ authorization_url: string | null }>(
        "select authorization_url from fin.payment_intents where id = $1",
        [intent.intent_id],
      );
      return rows[0]?.authorization_url ?? null;
    });
    if (again) return result(again);
    throw new DomainError(
      "SERVICE_UNAVAILABLE",
      error instanceof ProviderError && error.retryable
        ? "The payment service is busy. Try again in a minute."
        : "We could not start the payment. Try again or contact us.",
    );
  }

  await withTx({ kind: "service" }, (tx) =>
    tx.query("select fin.fn_mark_intent_pending($1, $2, $3)", [intent.intent_id, init.authorizationUrl, init.accessCode]),
  );
  return result(init.authorizationUrl);
}

/** Our references look like PAY-7K3Q9X2M. The same Paystack account may take other payments (its own payment pages). */
const OUR_REFERENCE = /^PAY-[2-9A-Z]{8}$/;
const REFUND_EVENTS = new Set(["refund.pending", "refund.processing", "refund.processed", "refund.failed", "refund.needs-attention"]);
const DISPUTE_EVENTS = new Set(["charge.dispute.create", "charge.dispute.remind", "charge.dispute.resolve"]);

export type WebhookOutcome = { status: number; body: { received: boolean; result?: string } };

/**
 * FND-PAY-04/05, PRD section 18: verify signature, dedupe, Verify Transaction, settle in one transaction.
 * The webhook body is used only to find the reference. Amounts always come from Verify.
 */
export async function handlePaymentWebhook(provider: PaymentProvider, rawBody: string, headers: Headers): Promise<WebhookOutcome> {
  if (!provider.verifyWebhookSignature(rawBody, headers)) return { status: 401, body: { received: false } };

  let event;
  try {
    event = provider.parseWebhook(rawBody);
  } catch {
    return { status: 400, body: { received: false } };
  }

  const fresh = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ fresh: boolean }>("select fin.fn_record_webhook($1, $2, $3) as fresh", [
      provider.name,
      event.eventKey,
      event.eventType,
    ]);
    if (rows[0]!.fresh) return true;
    // Seen before. Reprocess only if the earlier attempt failed or never finished (settlement is idempotent).
    const prior = await tx.query<{ processing_status: string; result: string | null }>(
      "select processing_status, result from fin.webhook_receipts where provider = $1 and event_key = $2",
      [provider.name, event.eventKey],
    );
    const p = prior.rows[0];
    return p?.processing_status === "failed" || p?.processing_status === "received" ? "retry" : (p?.result ?? "duplicate");
  });
  if (fresh !== true && fresh !== "retry") return { status: 200, body: { received: true, result: `duplicate:${fresh}` } };

  const finish = (status: string, result: string, error?: string) =>
    withTx({ kind: "service" }, (tx) =>
      tx.query("select fin.fn_finish_webhook($1, $2, $3, $4, $5)", [provider.name, event.eventKey, status, result, error ?? null]),
    );

  const reference = event.reference;
  const handler =
    !reference || !OUR_REFERENCE.test(reference) ? null
    : event.eventType === "charge.success" ? () => settleByReference(provider, reference)
    : REFUND_EVENTS.has(event.eventType) ? () => refreshRefundsFor(provider, reference)
    : DISPUTE_EVENTS.has(event.eventType) && event.disputeId ? () => recordDispute(provider, reference, event.disputeId!)
    : null;
  if (!handler) {
    await finish("ignored", event.eventType);
    return { status: 200, body: { received: true, result: "ignored" } };
  }

  try {
    const result = await handler();
    await finish("processed", result);
    return { status: 200, body: { received: true, result } };
  } catch (error) {
    await finish("failed", "error", error instanceof Error ? error.message : String(error)).catch(() => {});
    // 500 makes the provider retry; the receipt is marked failed so the retry is processed.
    return { status: 500, body: { received: false } };
  }
}

export type ReceiptDeps = { sendEmail?: SendEmail; origin?: string };

/**
 * Calls Verify and settles inside one database transaction. Safe to call any number of times.
 * D-072: the first allocation (only that one: replays return `duplicate`) emails the customer a receipt.
 */
export async function settleByReference(provider: PaymentProvider, reference: string, deps: ReceiptDeps = {}): Promise<string> {
  const v = await provider.verify(reference);
  if (v.reference !== reference) return "reference_mismatch";
  if (v.status !== "success" && v.status !== "failed") return `not_final:${v.status}`;
  const result = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ result: string }>(
      "select fin.fn_settle_verified_transaction($1, $2, $3, $4, $5, $6, $7, $8, $9) as result",
      [provider.name, reference, v.providerTransactionId, v.amountKobo.toString(), v.currency, v.status, v.paidAt, v.channel, JSON.stringify(v.raw)],
    );
    return rows[0]!.result;
  });
  if (result.startsWith("allocated")) await emailCardReceipt(reference, v.amountKobo, deps);
  return result;
}

async function emailCardReceipt(reference: string, amountKobo: bigint, deps: ReceiptDeps): Promise<void> {
  const send = deps.sendEmail ?? (emailConfigured() ? sendEmail : null);
  if (!send) return;
  try {
    const { token, hash } = newGuestToken();
    const c = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ email: string | null; full_name: string; number: string; invoice_id: string; unit: string; outstanding: string | null }>(
        `select c.email, c.full_name, i.number, i.id as invoice_id, u.name as unit,
           (select b.outstanding_kobo::text from fin.invoice_balance b where b.invoice_id = i.id) as outstanding
         from fin.payment_intents pi join fin.invoices i on i.id = pi.invoice_id join crm.customers c on c.id = i.customer_id
         join core.business_units u on u.id = pi.business_unit_id where pi.reference = $1`,
        [reference],
      );
      const row = rows[0];
      if (row?.email) await tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [row.invoice_id, hash]);
      return row;
    });
    if (!c?.email) return;
    await sendConfirmation(send, paymentReceived({ to: c.email, name: c.full_name, amount: formatNaira(amountKobo), invoiceNumber: c.number,
      unit: c.unit, invoiceUrl: `${deps.origin ?? site.url}${guestInvoicePath(c.number, token)}`, method: "card", balance: c.outstanding && BigInt(c.outstanding) > 0n ? formatNaira(BigInt(c.outstanding)) : null }));
  } catch (e) {
    // The payment is settled; a receipt that could not be sent must never undo or fail it.
    console.error("card receipt failed", (e as { code?: string }).code ?? "unknown");
  }
}

/** FND-PAY-08: every 15 minutes, verify Pending intents older than 10 minutes and expire those past 24 hours. */
export async function reverifyPendingIntents(provider: PaymentProvider): Promise<{ checked: number; settled: number; expired: number }> {
  const due = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ intent_id: string; reference: string; provider: string }>(
      "select * from fin.fn_intents_to_reverify(25)",
    );
    return rows.filter((r) => r.provider === provider.name);
  });
  let settled = 0;
  await inBatches(due, async (row) => {
    try {
      const result = await settleByReference(provider, row.reference);
      if (result.startsWith("allocated")) settled++;
    } catch {
      // Left pending; the next run tries again.
    }
  });
  const expired = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ n: number }>("select fin.fn_expire_intents() as n");
    return rows[0]!.n;
  });
  return { checked: due.length, settled, expired };
}

/** A few at a time: fast enough for a serverless time limit, gentle on the provider and the connection pool. */
async function inBatches<T>(items: T[], work: (item: T) => Promise<void>, size = 5): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(work));
}

// ---------------------------------------------------------------- coming back from checkout

export type ReturnResult = "paid" | "checking" | "failed" | "review";

/**
 * The customer is back from the provider with `?reference=` in the URL. The URL proves nothing: the reference must belong
 * to this invoice, and the answer comes from Verify. Settling here means they see "Paid" at once, even if the webhook is
 * late. Null when the reference is not ours to talk about.
 */
export async function confirmReturn(provider: PaymentProvider, invoiceId: string, reference: string | undefined, deps: ReceiptDeps = {}): Promise<ReturnResult | null> {
  if (!reference || !OUR_REFERENCE.test(reference)) return null;
  const statusOf = () => withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ status: string }>(
      "select status from fin.payment_intents where reference = $1 and invoice_id = $2 and provider = $3", [reference, invoiceId, provider.name]);
    return rows[0]?.status;
  });
  let status = await statusOf();
  if (!status) return null;
  if (["created", "pending", "failed", "expired"].includes(status)) {
    try {
      await settleByReference(provider, reference, deps);
      status = (await statusOf()) ?? status;
    } catch {
      return "checking"; // The webhook or the 15 minute job finishes it.
    }
  }
  if (status === "succeeded" || status === "refund_pending") return "paid";
  if (status === "exception" || status === "reversed") return "review";
  return status === "failed" ? "failed" : "checking";
}

// ---------------------------------------------------------------- refunds (FND-PAY-09)

type RefundRow = { id: string; status: string; provider_refund_id: string | null; provider_transaction_id: string; amount_kobo: string };

const REFUND_SQL = `select r.id, r.status, r.provider_refund_id, t.provider_transaction_id, r.amount_kobo::text
  from fin.refunds r join fin.payment_transactions t on t.id = r.transaction_id
  where t.provider = $1 and r.status in ('approved', 'processing')`;

/** What the provider sees as our ID for a refund. Derived from the row, so every retry sends the same one. */
const refundReference = (id: string) => `refund-${id}`;

/**
 * Move one refund forward: send it if the provider has not confirmed it, otherwise ask how it is doing.
 * The row is marked processing before the call, and the call carries our reference, so a crash, a timeout or two workers
 * at once can never pay a customer twice. Only a definite "no" from the provider fails it.
 */
async function advanceRefund(provider: PaymentProvider, r: RefundRow): Promise<string> {
  const service = <T>(sql: string, params: unknown[]) => withTx({ kind: "service" }, async (tx) => (await tx.query<{ v: T }>(sql, params)).rows[0]!.v);
  if (r.status === "approved") await service("select fin.fn_refund_processing($1) as v", [r.id]);
  let result: RefundResult;
  try {
    result = r.provider_refund_id
      ? await provider.fetchRefund(r.provider_refund_id)
      : await provider.refund(r.provider_transaction_id, kobo(r.amount_kobo), refundReference(r.id));
  } catch (error) {
    // 400 and 422 on sending are the provider refusing this refund. Anything else (a bad key, a timeout) is tried again.
    const refused = !r.provider_refund_id && error instanceof ProviderError && (error.httpStatus === 400 || error.httpStatus === 422);
    await alertTech(refused ? "refund_refused" : "refund_send", error, { refund: r.id });
    if (!refused) return "retry";
    await service("select fin.fn_complete_refund($1, false) as v", [r.id]);
    return "failed";
  }
  if (!r.provider_refund_id) await service("select fin.fn_refund_processing($1, $2) as v", [r.id, result.providerRefundId]);
  if (result.status === "processed" || result.status === "failed") {
    await service("select fin.fn_complete_refund($1, $2, $3) as v", [r.id, result.status === "processed", result.providerRefundId]);
  } else if (result.status === "needs_attention") {
    await service("select fin.fn_refund_needs_attention($1) as v", [r.id]);
  }
  return result.status;
}

/** After an approval, and every 15 minutes: send approved refunds and follow the ones in progress. */
export async function runRefunds(provider: PaymentProvider): Promise<{ checked: number; done: number }> {
  const rows = await withTx({ kind: "service" }, async (tx) =>
    (await tx.query<RefundRow>(`${REFUND_SQL} order by (r.status = 'approved') desc, r.updated_at limit 25`, [provider.name])).rows);
  let done = 0;
  await inBatches(rows, async (r) => {
    try {
      if ((await advanceRefund(provider, r)) === "processed") done++;
    } catch (error) {
      await alertTech("refund_advance", error, { refund: r.id });
    }
  });
  return { checked: rows.length, done };
}

async function refreshRefundsFor(provider: PaymentProvider, reference: string): Promise<string> {
  const rows = await withTx({ kind: "service" }, async (tx) => (await tx.query<RefundRow>(`${REFUND_SQL} and t.reference = $2`, [provider.name, reference])).rows);
  const results: string[] = [];
  for (const r of rows) results.push(await advanceRefund(provider, r));
  return results.length ? `refund:${results.join(",")}` : "no_open_refund";
}

async function recordDispute(provider: PaymentProvider, reference: string, disputeId: string): Promise<string> {
  const d = await provider.fetchDispute(disputeId);
  if (d.reference !== reference) return "reference_mismatch";
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ v: string }>("select fin.fn_record_dispute($1, $2, $3, $4, $5) as v",
      [provider.name, reference, disputeId, d.status, d.amountKobo?.toString() ?? null]);
    return `dispute:${rows[0]!.v}`;
  });
}
