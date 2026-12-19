import { describe, expect, it } from "vitest";
import { depositFor, quoteTotal } from "@/domain/ops/quote-money";

describe("Phase B reuses Phase A money arithmetic", () => {
  it("adds engagement fee, travel, accommodation and per diem in integer kobo", () => {
    expect(quoteTotal([
      { quantity: 1, unitPriceKobo: 10_000_000n },
      { quantity: 1, unitPriceKobo: 1_000_000n },
      { quantity: 2, unitPriceKobo: 500_000n },
      { quantity: 2, unitPriceKobo: 250_000n },
    ])).toBe(12_500_000n);
    expect(depositFor(12_500_000n, { mode: "percentage", percent: 50 })).toBe(6_250_000n);
  });

  it("never rounds a fractional kobo down when calculating a deposit", () => {
    expect(depositFor(101n, { mode: "percentage", percent: 50 })).toBe(51n);
  });
});
