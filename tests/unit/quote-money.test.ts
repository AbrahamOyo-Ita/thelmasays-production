import { describe, expect, it } from "vitest";
import { depositFor, parseNairaInput, quoteTotal } from "@/domain/ops/quote-money";

describe("Phase A quote money (CLN-004/006)", () => {
  it("adds service, extra and transport lines using bigint kobo", () => {
    expect(quoteTotal([
      { quantity: 1, unitPriceKobo: 9_000_000n },
      { quantity: 2, unitPriceKobo: 1_000_000n },
      { quantity: 1, unitPriceKobo: 1_000_000n },
    ])).toBe(12_000_000n);
  });

  it("rejects negative prices and invalid quantities", () => {
    expect(() => quoteTotal([{ quantity: 1, unitPriceKobo: -1n }])).toThrow();
    expect(() => quoteTotal([{ quantity: 1.5, unitPriceKobo: 100n }])).toThrow();
    expect(() => quoteTotal([{ quantity: 0, unitPriceKobo: 100n }])).toThrow();
  });

  it("defaults to a 50 percent deposit and rounds up to the next kobo", () => {
    expect(depositFor(12_000_000n, { mode: "percentage", percent: 50 })).toBe(6_000_000n);
    expect(depositFor(101n, { mode: "percentage", percent: 50 })).toBe(51n);
  });

  it("supports no deposit and a capped fixed deposit", () => {
    expect(depositFor(12_000_000n, { mode: "none" })).toBe(0n);
    expect(depositFor(12_000_000n, { mode: "fixed", amountKobo: 4_000_000n })).toBe(4_000_000n);
    expect(() => depositFor(100n, { mode: "fixed", amountKobo: 101n })).toThrow();
  });

  it("parses an admin price exactly without floating-point arithmetic", () => {
    expect(parseNairaInput("185000.50")).toBe(18_500_050n);
    expect(parseNairaInput("0.01")).toBe(1n);
    expect(() => parseNairaInput("1.234")).toThrow();
    expect(() => parseNairaInput("-1")).toThrow();
  });
});
