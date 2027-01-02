/** FND-PAY-11: everything provider specific lives behind this interface. Amounts are integer kobo. */
export type ProviderName = "paystack" | "fake";

export type InitializeInput = {
  reference: string;
  amountKobo: bigint;
  currency: string;
  email: string;
  callbackUrl: string;
  channels?: string[];
  /** IDs only (no personal data). */
  metadata: Record<string, string>;
};

export type InitializeResult = { authorizationUrl: string; accessCode: string };

export type VerifiedTransaction = {
  providerTransactionId: string;
  reference: string;
  /** "success", "failed", "abandoned", "ongoing", "pending", "reversed" */
  status: string;
  amountKobo: bigint;
  currency: string;
  channel: string | null;
  paidAt: string | null;
  raw: unknown;
};

export type WebhookEvent = {
  /** Unique per provider event; used for dedupe in fin.webhook_receipts. */
  eventKey: string;
  eventType: string;
  /** The transaction's reference. Only used to look the record up again with the provider. */
  reference: string | null;
  /** Present for dispute events. Only used to fetch the dispute. */
  disputeId?: string | null;
};

/** "needs_attention": the provider lacks the customer's bank details; staff finish it in the provider's dashboard. */
export type RefundResult = { providerRefundId: string; status: "pending" | "processed" | "failed" | "needs_attention" };

export type DisputeResult = { reference: string; status: "open" | "won" | "lost"; amountKobo: bigint | null };

export interface PaymentProvider {
  readonly name: ProviderName;
  /** True when no real money moves (a test key). Pages say so. */
  readonly testMode: boolean;
  initialize(input: InitializeInput): Promise<InitializeResult>;
  verify(reference: string): Promise<VerifiedTransaction>;
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean;
  parseWebhook(rawBody: string): WebhookEvent;
  /** `refundReference` is ours and unique per refund: repeating a call returns the first refund, never a second one. */
  refund(providerTransactionId: string, amountKobo: bigint, refundReference: string): Promise<RefundResult>;
  fetchRefund(providerRefundId: string): Promise<RefundResult>;
  fetchDispute(disputeId: string): Promise<DisputeResult>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly httpStatus: number | null = null,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
