import "server-only";
import { DomainError } from "@/lib/db/errors";
import { kobo, withTx, type Actor } from "@/lib/db/server";
import { ProviderError, type PaymentProvider } from "./providers/types";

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

  if (event.eventType !== "charge.success" || !event.reference) {
    await finish("ignored", event.eventType);
    return { status: 200, body: { received: true, result: "ignored" } };
  }

  try {
    const result = await settleByReference(provider, event.reference);
    await finish("processed", result);
    return { status: 200, body: { received: true, result } };
  } catch (error) {
    await finish("failed", "error", error instanceof Error ? error.message : String(error)).catch(() => {});
    // 500 makes the provider retry; the receipt is marked failed so the retry is processed.
    return { status: 500, body: { received: false } };
  }
}

/** Calls Verify and settles inside one database transaction. Safe to call any number of times. */
export async function settleByReference(provider: PaymentProvider, reference: string): Promise<string> {
  const v = await provider.verify(reference);
  if (v.reference !== reference) return "reference_mismatch";
  if (v.status !== "success" && v.status !== "failed") return `not_final:${v.status}`;
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ result: string }>(
      "select fin.fn_settle_verified_transaction($1, $2, $3, $4, $5, $6, $7, $8, $9) as result",
      [provider.name, reference, v.providerTransactionId, v.amountKobo.toString(), v.currency, v.status, v.paidAt, v.channel, JSON.stringify(v.raw)],
    );
    return rows[0]!.result;
  });
}

/** FND-PAY-08: every 15 minutes, verify Pending intents older than 10 minutes and expire those past 24 hours. */
export async function reverifyPendingIntents(provider: PaymentProvider): Promise<{ checked: number; settled: number; expired: number }> {
  const due = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ intent_id: string; reference: string; provider: string }>(
      "select * from fin.fn_intents_to_reverify(50)",
    );
    return rows.filter((r) => r.provider === provider.name);
  });
  let settled = 0;
  for (const row of due) {
    try {
      const result = await settleByReference(provider, row.reference);
      if (result.startsWith("allocated")) settled++;
    } catch {
      // Left pending; the next run tries again.
    }
  }
  const expired = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ n: number }>("select fin.fn_expire_intents() as n");
    return rows[0]!.n;
  });
  return { checked: due.length, settled, expired };
}
