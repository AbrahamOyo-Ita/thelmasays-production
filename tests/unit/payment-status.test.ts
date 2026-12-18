import { describe, expect, it } from "vitest";
import fixtures from "../fixtures/payment-status.json";
import { derivePaymentStatus, PAYMENT_STATUSES } from "@/domain/fin/payment-status";

describe("derivePaymentStatus (FND-PAY-06)", () => {
  it.each(fixtures)("$name → $expected", (f) => {
    expect(
      derivePaymentStatus({
        totalKobo: BigInt(f.total),
        paidKobo: BigInt(f.paid),
        refundedKobo: BigInt(f.refunded),
        hasPendingIntent: f.pendingIntent,
        hasRefundPending: f.refundPending,
        hasOpenDispute: f.dispute,
        hasReversal: f.reversal,
      }),
    ).toBe(f.expected);
  });

  it("fixtures cover all ten states", () => {
    expect(new Set(fixtures.map((f) => f.expected))).toEqual(new Set(PAYMENT_STATUSES));
  });
});
