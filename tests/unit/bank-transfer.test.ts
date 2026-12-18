import { describe, expect, it } from "vitest";
import { parseNairaInput } from "@/lib/money";
import { checkReceipt, RECEIPT_MAX_BYTES, sniffReceipt } from "@/lib/receipt-file";

describe("parseNairaInput (staff and customers type amounts)", () => {
  it.each([
    ["60000", 6_000_000n],
    ["₦60,000", 6_000_000n],
    ["60,000.5", 6_000_050n],
    ["60,000.05", 6_000_005n],
    [" NGN 1,250 ", 125_000n],
  ])("%s is %s kobo", (input, kobo) => expect(parseNairaInput(input)).toBe(kobo));

  it.each(["", "0", "-500", "60.000.00", "1e5", "abc", "60,000.123", "₦"])("rejects %j", (input) => expect(parseNairaInput(input)).toBeNull());
});

describe("receipt files are recognised by content", () => {
  const bytes = (...xs: number[]) => new Uint8Array([...xs, ...new Array(16).fill(0)]);
  it("recognises JPG, PNG, WebP and PDF", () => {
    expect(sniffReceipt(bytes(0xff, 0xd8, 0xff, 0xe0))?.type).toBe("image/jpeg");
    expect(sniffReceipt(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.type).toBe("image/png");
    expect(sniffReceipt(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))?.type).toBe("image/webp");
    expect(sniffReceipt(new TextEncoder().encode("%PDF-1.7 ..."))?.type).toBe("application/pdf");
  });
  it("refuses other files, empty files and files over 4 MB", () => {
    expect(checkReceipt(new TextEncoder().encode("<html><script>")).ok).toBe(false);
    expect(checkReceipt(new Uint8Array()).ok).toBe(false);
    const big = new Uint8Array(RECEIPT_MAX_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(checkReceipt(big)).toEqual({ ok: false, message: "That file is over 4 MB. Send a screenshot instead." });
  });
});
