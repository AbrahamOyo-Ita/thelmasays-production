import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  ProviderError,
  type DisputeResult,
  type InitializeInput,
  type InitializeResult,
  type PaymentProvider,
  type RefundResult,
  type VerifiedTransaction,
  type WebhookEvent,
} from "./types";

const API = "https://api.paystack.co";

type PaystackEnvelope<T> = { status: boolean; message: string; data: T };

const sameHex = (expected: Buffer, hex: string) => /^[0-9a-f]{128}$/i.test(hex) && timingSafeEqual(expected, Buffer.from(hex, "hex"));

function refundResult(d: { id: number; status: string }): RefundResult {
  const status = d.status === "processed" ? "processed" : d.status === "failed" ? "failed" : d.status === "needs-attention" ? "needs_attention" : "pending";
  return { providerRefundId: String(d.id), status };
}

/** Paystack amounts are already in the currency subunit (kobo for NGN). */
export class PaystackProvider implements PaymentProvider {
  readonly name = "paystack" as const;
  readonly testMode: boolean;
  private readonly signingSecrets: string[];

  constructor(
    private readonly secretKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
    /** Webhook signing secret (whsec_...), or two separated by a comma while one is being rotated. */
    signingSecret = "",
  ) {
    if (!/^sk_(test|live)_/.test(secretKey)) throw new Error("PAYSTACK_SECRET_KEY must start with sk_test_ or sk_live_");
    this.testMode = secretKey.startsWith("sk_test_");
    this.signingSecrets = signingSecret.split(",").map((s) => s.trim()).filter(Boolean);
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${API}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${this.secretKey}`, "Content-Type": "application/json", ...init.headers },
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new ProviderError("Paystack did not respond", true);
    }
    const body = (await res.json().catch(() => null)) as PaystackEnvelope<T> | null;
    if (!res.ok || !body?.status) {
      throw new ProviderError(`Paystack ${path.split("?")[0]} failed with ${res.status}`, res.status >= 500 || res.status === 429, res.status);
    }
    return body.data;
  }

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    const data = await this.call<{ authorization_url: string; access_code: string }>("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo.toString(),
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        channels: input.channels,
        metadata: input.metadata,
      }),
    });
    return { authorizationUrl: data.authorization_url, accessCode: data.access_code };
  }

  async verify(reference: string): Promise<VerifiedTransaction> {
    const d = await this.call<{
      id: number;
      status: string;
      reference: string;
      amount: number;
      currency: string;
      channel: string | null;
      paid_at: string | null;
    }>(`/transaction/verify/${encodeURIComponent(reference)}`);
    if (!Number.isSafeInteger(d.amount)) throw new ProviderError("Paystack returned a non-integer amount", false);
    return {
      providerTransactionId: String(d.id),
      reference: d.reference,
      status: d.status,
      amountKobo: BigInt(d.amount),
      currency: d.currency,
      channel: d.channel,
      paidAt: d.paid_at,
      raw: { id: d.id, status: d.status, reference: d.reference, amount: d.amount, currency: d.currency, channel: d.channel, paid_at: d.paid_at },
    };
  }

  /**
   * Two schemes, both over the raw body and compared in constant time:
   * - Paystack-Signature: `t=<seconds>,v1=<key id>:<hex>`, HMAC SHA-512 of `<t>.<body>` with the whsec_ signing secret.
   *   During a rotation it can carry several v1 parts; any match is enough.
   * - X-Paystack-Signature (deprecated, sent while the account has a secret key): HMAC SHA-512 of the body with that key.
   * A replayed delivery is harmless (deduped, and the facts are always fetched again), so the timestamp is not aged out:
   * that would reject Paystack's own late retries.
   */
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean {
    const parts = (headers.get("paystack-signature") ?? "").split(",").map((p) => p.trim());
    const t = parts.find((p) => /^t=\d+$/.test(p))?.slice(2);
    if (t && this.signingSecrets.length) {
      const given = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(p.lastIndexOf(":") + 1));
      for (const secret of this.signingSecrets) {
        const expected = createHmac("sha512", secret).update(`${t}.${rawBody}`, "utf8").digest();
        if (given.some((hex) => sameHex(expected, hex))) return true;
      }
    }
    const expected = createHmac("sha512", this.secretKey).update(rawBody, "utf8").digest();
    return sameHex(expected, headers.get("x-paystack-signature") ?? "");
  }

  parseWebhook(rawBody: string): WebhookEvent {
    const body = JSON.parse(rawBody) as {
      event?: string;
      data?: { id?: number | string; reference?: string; transaction_reference?: string | null; transaction?: { reference?: string } };
    };
    const eventType = body.event ?? "unknown";
    const isDispute = eventType.startsWith("charge.dispute.");
    // Refund events carry no ID of their own: the same delivery retried has the same bytes, so its hash is the key.
    const id = body.data?.id ?? createHash("sha256").update(rawBody).digest("hex");
    return {
      eventKey: `${eventType}:${id}`,
      eventType,
      reference: body.data?.reference ?? body.data?.transaction?.reference ?? body.data?.transaction_reference ?? null,
      disputeId: isDispute && body.data?.id !== undefined ? String(body.data.id) : null,
    };
  }

  async refund(providerTransactionId: string, amountKobo: bigint, refundReference: string): Promise<RefundResult> {
    try {
      return refundResult(
        await this.call<{ id: number; status: string }>("/refund", {
          method: "POST",
          body: JSON.stringify({ transaction: providerTransactionId, amount: Number(amountKobo), reference: refundReference }),
        }),
      );
    } catch (error) {
      // 409: an earlier attempt got through although we never saw the answer. Use that refund.
      if (!(error instanceof ProviderError) || error.httpStatus !== 409) throw error;
      const found = await this.call<{ id: number; status: string } | { id: number; status: string }[]>(`/refund?reference=${encodeURIComponent(refundReference)}`);
      const list = [found].flat();
      if (list.length !== 1) throw new ProviderError("Paystack did not return exactly one refund for our reference", true);
      return refundResult(list[0]!);
    }
  }

  async fetchRefund(providerRefundId: string): Promise<RefundResult> {
    return refundResult(await this.call<{ id: number; status: string }>(`/refund/${encodeURIComponent(providerRefundId)}`));
  }

  async fetchDispute(disputeId: string): Promise<DisputeResult> {
    const d = await this.call<{ status: string; resolution: string | null; refund_amount: number | null; transaction: { reference: string } }>(
      `/dispute/${encodeURIComponent(disputeId)}`,
    );
    // "declined": the bank sided with us. Any other resolution (merchant-accepted, auto-accepted) gave the money back.
    const status = d.status !== "resolved" || !d.resolution ? "open" : d.resolution === "declined" ? "won" : "lost";
    return { reference: d.transaction.reference, status, amountKobo: Number.isSafeInteger(d.refund_amount) ? BigInt(d.refund_amount!) : null };
  }
}
