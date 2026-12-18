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
  /** Present for charge events. Only used to look the transaction up again with Verify. */
  reference: string | null;
};

export type RefundResult = { providerRefundId: string; status: "pending" | "processed" | "failed" };

export interface PaymentProvider {
  readonly name: ProviderName;
  initialize(input: InitializeInput): Promise<InitializeResult>;
  verify(reference: string): Promise<VerifiedTransaction>;
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean;
  parseWebhook(rawBody: string): WebhookEvent;
  refund(providerTransactionId: string, amountKobo: bigint): Promise<RefundResult>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
