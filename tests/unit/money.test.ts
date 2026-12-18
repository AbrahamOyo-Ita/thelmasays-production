import { describe, expect, it } from "vitest";
import { formatNaira, nairaToKobo, percentageOf } from "@/lib/money";

describe("money", () => {
  it("converts naira to kobo as bigint", () => {
    expect(nairaToKobo(120_000)).toBe(12_000_000n);
  });
  it("rejects fractional naira", () => {
    expect(() => nairaToKobo(1.5)).toThrow();
  });
  it("formats with naira sign and separators", () => {
    expect(formatNaira(18_500_000n)).toBe("₦185,000");
    expect(formatNaira(18_500_050n)).toBe("₦185,000.50");
    expect(formatNaira(0n)).toBe("₦0");
    expect(formatNaira(-6_000_000n)).toBe("-₦60,000");
  });
  it("computes the PRD acceptance deposit: 50% of ₦120,000 is ₦60,000", () => {
    expect(percentageOf(nairaToKobo(120_000), 50)).toBe(6_000_000n);
  });
  it("rounds deposits up to the next kobo", () => {
    expect(percentageOf(1n, 50)).toBe(1n);
    expect(percentageOf(333n, 33)).toBe(110n);
  });
});
