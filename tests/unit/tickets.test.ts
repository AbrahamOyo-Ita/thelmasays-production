import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { hashTicketToken, newTicketToken, ticketPath, tokenFromScan, priceLabel } = await import("@/domain/evt/tickets");
const { orderSchema } = await import("@/domain/evt/order-schema");
const { qrPath } = await import("@/lib/qr");

describe("ticket tokens (EVT-005)", () => {
  it("are 128-bit, url-safe, and stored only as a 32-byte hash", () => {
    const a = newTicketToken();
    const b = newTicketToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toHaveLength(32);
    expect(hashTicketToken(a.token)!.equals(a.hash)).toBe(true);
  });

  it("refuse junk before it reaches the database", () => {
    expect(hashTicketToken("")).toBeNull();
    expect(hashTicketToken("short")).toBeNull();
    expect(hashTicketToken("x".repeat(22) + "'")).toBeNull();
  });

  it("read the token from what a scanner sees: our URL or the bare token", () => {
    const { token } = newTicketToken();
    expect(tokenFromScan(`https://thelmasays.com${ticketPath(token)}`)).toBe(token);
    expect(tokenFromScan(` ${token} `)).toBe(token);
    expect(tokenFromScan(`https://thelmasays.com/t/${token}?utm=x`)).toBe(token);
    expect(tokenFromScan("https://example.com/pay/INV-2026-000001")).toBeNull();
    expect(tokenFromScan("WIFI:S:guest;;")).toBeNull();
  });
});

describe("order schema", () => {
  const base = { eventId: "00000000-0000-4000-8000-000000000001", buyerName: "Ada Obi", email: " ADA@Example.com ",
    items: [{ ticketTypeId: "00000000-0000-4000-8000-000000000002", attendees: [{ name: "Ada Obi" }] }] };

  it("normalises email and has no amount field", () => {
    const r = orderSchema.parse({ ...base, totalKobo: "1" });
    expect(r.email).toBe("ada@example.com");
    expect("totalKobo" in r).toBe(false);
  });

  it("needs a name per ticket and at least one ticket", () => {
    expect(orderSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(orderSchema.safeParse({ ...base, items: [{ ...base.items[0], attendees: [{ name: "" }] }] }).success).toBe(false);
  });
});

describe("display", () => {
  it("formats prices and draws a QR", () => {
    expect(priceLabel("0")).toBe("Free");
    expect(priceLabel("2500000")).toBe("₦25,000");
    const q = qrPath("https://thelmasays.com/t/AAAAAAAAAAAAAAAAAAAAAA");
    expect(q.size).toBeGreaterThanOrEqual(21);
    expect(q.d.startsWith("M")).toBe(true);
  });
});
