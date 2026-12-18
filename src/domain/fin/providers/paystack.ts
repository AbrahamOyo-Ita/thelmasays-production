import { createHmac, timingSafeEqual } from "node:crypto";
import {
  ProviderError,
  type InitializeInput,
  type InitializeResult,
  type PaymentProvider,
  type RefundResult,
  type VerifiedTransaction,
  type WebhookEvent,
} from "./types";

const API = "https://api.paystack.co";

type PaystackEnvelope<T> = { status: boolean; message: string; data: T };

/** Paystack amounts are already in the currency subunit (kobo for NGN). */
export class PaystackProvider implements PaymentProvider {
  readonly name = "paystack" as const;

  constructor(
    private readonly secretKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!/^sk_(test|live)_/.test(secretKey)) throw new Error("PAYSTACK_SECRET_KEY must start with sk_test_ or sk_live_");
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
      throw new ProviderError(`Paystack ${path.split("?")[0]} failed with ${res.status}`, res.status >= 500 || res.status === 429);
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

  /** HMAC SHA-512 of the raw body with the secret key, compared in constant time. */
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean {
    const given = headers.get("x-paystack-signature") ?? "";
    if (!/^[0-9a-f]{128}$/i.test(given)) return false;
    const expected = createHmac("sha512", this.secretKey).update(rawBody, "utf8").digest();
    return timingSafeEqual(expected, Buffer.from(given, "hex"));
  }

  parseWebhook(rawBody: string): WebhookEvent {
    const body = JSON.parse(rawBody) as { event?: string; data?: { id?: number | string; reference?: string; transaction?: { reference?: string } } };
    const eventType = body.event ?? "unknown";
    const id = body.data?.id ?? body.data?.reference ?? "none";
    return {
      eventKey: `${eventType}:${id}`,
      eventType,
      reference: body.data?.reference ?? body.data?.transaction?.reference ?? null,
    };
  }

  async refund(providerTransactionId: string, amountKobo: bigint): Promise<RefundResult> {
    const d = await this.call<{ id: number; status: string }>("/refund", {
      method: "POST",
      body: JSON.stringify({ transaction: providerTransactionId, amount: amountKobo.toString() }),
    });
    return { providerRefundId: String(d.id), status: d.status === "processed" ? "processed" : d.status === "failed" ? "failed" : "pending" };
  }
}
