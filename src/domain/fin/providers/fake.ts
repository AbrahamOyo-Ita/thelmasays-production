import { createHmac, timingSafeEqual } from "node:crypto";
import { ProviderError, type DisputeResult, type InitializeInput, type InitializeResult, type PaymentProvider, type RefundResult, type VerifiedTransaction, type WebhookEvent } from "./types";

/**
 * In-memory provider for tests and local demos. Behaves like Paystack: signed webhooks, verify by reference.
 * Never selected in production (see getPaymentProvider).
 */
export class FakeProvider implements PaymentProvider {
  readonly name = "fake" as const;
  readonly testMode = true;
  readonly initialized = new Map<string, InitializeInput>();
  /** What Verify returns per reference. Tests set this to simulate the provider's truth. */
  readonly truth = new Map<string, VerifiedTransaction>();
  verifyCalls = 0;
  /** Refunds by our reference, as the provider knows them. Tests change `status` to simulate progress. */
  readonly refunds = new Map<string, RefundResult & { amountKobo: bigint }>();
  readonly disputes = new Map<string, DisputeResult>();
  nextRefundStatus: RefundResult["status"] = "processed";
  /** When set, the next refund call reaches the provider but its answer is lost (a timeout). */
  loseNextRefundAnswer = false;
  refundError: Error | null = null;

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
    const body = JSON.parse(rawBody) as { event?: string; data?: { id?: number; reference?: string; transaction_reference?: string } };
    return {
      eventKey: `${body.event}:${body.data?.id ?? rawBody}`, eventType: body.event ?? "unknown",
      reference: body.data?.reference ?? body.data?.transaction_reference ?? null,
      disputeId: body.event?.startsWith("charge.dispute.") ? String(body.data?.id) : null,
    };
  }

  async refund(_providerTransactionId: string, amountKobo: bigint, refundReference: string): Promise<RefundResult> {
    if (this.refundError) throw this.refundError;
    if (!this.refunds.has(refundReference)) {
      this.refunds.set(refundReference, { providerRefundId: `${this.refunds.size + 1}-${refundReference}`, status: this.nextRefundStatus, amountKobo });
    }
    if (this.loseNextRefundAnswer) {
      this.loseNextRefundAnswer = false;
      throw new ProviderError("timeout", true);
    }
    return this.refunds.get(refundReference)!;
  }

  async fetchRefund(providerRefundId: string): Promise<RefundResult> {
    const found = [...this.refunds.values()].find((r) => r.providerRefundId === providerRefundId);
    if (!found) throw new ProviderError("not found", false, 404);
    return found;
  }

  async fetchDispute(disputeId: string): Promise<DisputeResult> {
    const d = this.disputes.get(disputeId);
    if (!d) throw new ProviderError("not found", false, 404);
    return d;
  }
}
