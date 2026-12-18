/**
 * FND-PAY-06: payment status is derived, never stored. Mirrors fin.derive_payment_status in Postgres;
 * both are checked against tests/fixtures/payment-status.json.
 */
export const PAYMENT_STATUSES = [
  "unpaid",
  "pending",
  "partially_paid",
  "paid",
  "overpaid",
  "refund_pending",
  "partially_refunded",
  "refunded",
  "disputed",
  "reversed",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type PaymentFacts = {
  totalKobo: bigint;
  paidKobo: bigint;
  refundedKobo: bigint;
  hasPendingIntent: boolean;
  hasRefundPending: boolean;
  hasOpenDispute: boolean;
  hasReversal: boolean;
};

export function derivePaymentStatus(f: PaymentFacts): PaymentStatus {
  if (f.hasOpenDispute) return "disputed";
  if (f.hasReversal && f.paidKobo === 0n) return "reversed";
  if (f.hasRefundPending) return "refund_pending";
  if (f.refundedKobo > 0n && f.refundedKobo >= f.paidKobo) return "refunded";
  if (f.refundedKobo > 0n) return "partially_refunded";
  if (f.paidKobo > f.totalKobo) return "overpaid";
  if (f.paidKobo === f.totalKobo && f.totalKobo > 0n) return "paid";
  if (f.paidKobo > 0n) return "partially_paid";
  if (f.hasPendingIntent) return "pending";
  return "unpaid";
}

/** Labels for UI badges (dot plus label). */
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  pending: "Pending",
  partially_paid: "Partially paid",
  paid: "Paid",
  overpaid: "Overpaid",
  refund_pending: "Refund pending",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  disputed: "Disputed",
  reversed: "Reversed",
};

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, "success" | "warning" | "danger" | "info" | "neutral"> = {
  unpaid: "neutral",
  pending: "info",
  partially_paid: "warning",
  paid: "success",
  overpaid: "warning",
  refund_pending: "info",
  partially_refunded: "neutral",
  refunded: "neutral",
  disputed: "danger",
  reversed: "danger",
};
