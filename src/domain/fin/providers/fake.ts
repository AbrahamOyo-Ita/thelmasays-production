import { createHmac, timingSafeEqual } from "node:crypto";
import type { InitializeInput, InitializeResult, PaymentProvider, RefundResult, VerifiedTransaction, WebhookEvent } from "./types";

/**
 * In-memory provider for tests and local demos. Behaves like Paystack: signed webhooks, verify by reference.
 * Never selected in production (see getPaymentProvider).
 */
export class FakeProvider implements PaymentProvider {
  readonly name = "fake" as const;
  readonly initialized = new Map<string, InitializeInput>();
  /** What Verify returns per reference. Tests set this to simulate the provider's truth. */
  readonly truth = new Map<string, VerifiedTransaction>();
  verifyCalls = 0;

  constructor(readonly secret = "fake_secret") {}

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    this.initialized.set(input.reference, input);
    return { authorizationUrl: `https://checkout.fake.test/${input.reference}`, accessCode: `ac_${input.reference}` };
  }

  /** Simulate a customer paying: the provider now knows about the transaction. */
  pay(reference: string, overrides: Partial<VerifiedTransaction> = {}): VerifiedTransaction {
    const init = this.initialized.get(reference);
    const tx: VerifiedTransaction = {
      providerTransactionId: overrides.providerTransactionId ?? `${Math.floor(Math.random() * 1e12)}`,
      reference,
      status: "success",
      amountKobo: init?.amountKobo ?? 0n,
      currency: init?.currency ?? "NGN",
      channel: "card",
      paidAt: new Date().toISOString(),
      raw: {},
      ...overrides,
    };
    this.truth.set(reference, tx);
    return tx;
  }

  async verify(reference: string): Promise<VerifiedTransaction> {
    this.verifyCalls++;
    const tx = this.truth.get(reference);
    if (!tx) {
      return { providerTransactionId: "0", reference, status: "abandoned", amountKobo: 0n, currency: "NGN", channel: null, paidAt: null, raw: {} };
    }
    return tx;
  }

  sign(rawBody: string): string {
    return createHmac("sha512", this.secret).update(rawBody).digest("hex");
  }

  webhookBody(tx: VerifiedTransaction): string {
    // Deliberately carries an inflated amount: the server must ignore webhook amounts and use Verify.
    return JSON.stringify({ event: "charge.success", data: { id: Number(tx.providerTransactionId), reference: tx.reference, amount: 1 } });
  }

  verifyWebhookSignature(rawBody: string, headers: Headers): boolean {
    const given = headers.get("x-paystack-signature") ?? "";
    if (!/^[0-9a-f]{128}$/i.test(given)) return false;
    return timingSafeEqual(Buffer.from(this.sign(rawBody), "hex"), Buffer.from(given, "hex"));
  }

  parseWebhook(rawBody: string): WebhookEvent {
    const body = JSON.parse(rawBody) as { event?: string; data?: { id?: number; reference?: string } };
    return { eventKey: `${body.event}:${body.data?.id}`, eventType: body.event ?? "unknown", reference: body.data?.reference ?? null };
  }

  async refund(providerTransactionId: string): Promise<RefundResult> {
    return { providerRefundId: `rf_${providerTransactionId}`, status: "processed" };
  }
}
