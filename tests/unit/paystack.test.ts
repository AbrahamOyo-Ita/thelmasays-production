import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { PaystackProvider } from "@/domain/fin/providers/paystack";

vi.mock("server-only", () => ({}));
const { resolvePaymentProvider } = await import("@/domain/fin/providers");

const KEY = "sk_test_abc";
const BODY = '{"event":"charge.success","data":{"id":1,"reference":"PAY-7K3Q9X2M"}}';
const hmac = (key: string, text: string) => createHmac("sha512", key).update(text).digest("hex");
const signed = (h: Record<string, string>) => new Headers(h);

/** A Paystack that answers from a list, and remembers what it was asked. */
function api(...answers: { status?: number; data?: unknown }[]) {
  const calls: { url: string; body: Record<string, unknown> | null }[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    const a = answers.shift()!;
    const status = a.status ?? 200;
    return new Response(JSON.stringify({ status: status < 400, message: "", data: a.data }), { status });
  }) as unknown as typeof fetch;
  return { calls, provider: new PaystackProvider(KEY, impl) };
}

describe("webhook signatures (FND-PAY-04)", () => {
  const p = new PaystackProvider(KEY, fetch, "whsec_new, whsec_old");
  it("accepts the secret key header and refuses a changed body, another key or no header", () => {
    expect(p.verifyWebhookSignature(BODY, signed({ "x-paystack-signature": hmac(KEY, BODY) }))).toBe(true);
    expect(p.verifyWebhookSignature(BODY + " ", signed({ "x-paystack-signature": hmac(KEY, BODY) }))).toBe(false);
    expect(p.verifyWebhookSignature(BODY, signed({ "x-paystack-signature": hmac("sk_test_other", BODY) }))).toBe(false);
    expect(p.verifyWebhookSignature(BODY, signed({}))).toBe(false);
  });
  it("accepts the signing secret header, either secret during a rotation", () => {
    const old = hmac("whsec_old", `1767312000.${BODY}`);
    expect(p.verifyWebhookSignature(BODY, signed({ "paystack-signature": `t=1767312000,v1=whk_1:${old}` }))).toBe(true);
    expect(p.verifyWebhookSignature(BODY, signed({ "paystack-signature": `t=1767312000,v1=whk_2:${"0".repeat(128)},v1=whk_1:${old}` }))).toBe(true);
    expect(p.verifyWebhookSignature(BODY, signed({ "paystack-signature": `t=1767312001,v1=whk_1:${old}` }))).toBe(false);
    expect(new PaystackProvider(KEY).verifyWebhookSignature(BODY, signed({ "paystack-signature": `t=1767312000,v1=whk_1:${old}` }))).toBe(false);
  });
});

describe("webhook parsing", () => {
  const p = new PaystackProvider(KEY);
  const refund = (ref: string) => JSON.stringify({ event: "refund.processed", data: { status: "processed", transaction_reference: ref, refund_reference: null, amount: "5000" } });
  it("finds the transaction behind refunds and disputes", () => {
    expect(p.parseWebhook(refund("PAY-AAAAAAAA")).reference).toBe("PAY-AAAAAAAA");
    expect(p.parseWebhook(JSON.stringify({ event: "charge.dispute.create", data: { id: 358950, transaction: { reference: "PAY-BBBBBBBB" } } })))
      .toMatchObject({ eventKey: "charge.dispute.create:358950", reference: "PAY-BBBBBBBB", disputeId: "358950" });
  });
  it("keeps two refund events apart although neither has an ID", () => {
    expect(p.parseWebhook(refund("PAY-AAAAAAAA")).eventKey).not.toBe(p.parseWebhook(refund("PAY-BBBBBBBB")).eventKey);
    expect(p.parseWebhook(refund("PAY-AAAAAAAA")).eventKey).toBe(p.parseWebhook(refund("PAY-AAAAAAAA")).eventKey);
  });
});

describe("refunds and disputes", () => {
  it("sends our reference, and on 409 uses the refund that already exists", async () => {
    const { provider, calls } = api({ status: 409 }, { data: [{ id: 7, status: "pending" }] });
    expect(await provider.refund("99", 5000n, "refund-abc12345")).toEqual({ providerRefundId: "7", status: "pending" });
    expect(calls[0]!.body).toEqual({ transaction: "99", amount: 5000, reference: "refund-abc12345" });
    expect(calls[1]!.url).toContain("/refund?reference=refund-abc12345");
  });
  it("maps provider states", async () => {
    const { provider } = api({ data: { id: 1, status: "needs-attention" } }, { data: { id: 1, status: "processing" } });
    expect((await provider.fetchRefund("1")).status).toBe("needs_attention");
    expect((await provider.fetchRefund("1")).status).toBe("pending");
  });
  it.each([["awaiting-merchant-feedback", null, "open"], ["resolved", "declined", "won"], ["resolved", "merchant-accepted", "lost"], ["resolved", "auto-accepted", "lost"]])(
    "a dispute that is %s / %s is %s", async (status, resolution, expected) => {
      const { provider } = api({ data: { status, resolution, refund_amount: 5800, transaction: { reference: "PAY-7K3Q9X2M" } } });
      expect(await provider.fetchDispute("1")).toEqual({ reference: "PAY-7K3Q9X2M", status: expected, amountKobo: 5800n });
    });
});

describe("which provider runs", () => {
  const live = { NETLIFY: "true", CONTEXT: "production" };
  vi.spyOn(console, "error").mockImplementation(() => {});
  it("refuses a test key on the live site unless a demo is allowed", () => {
    expect(resolvePaymentProvider({ ...live, PAYSTACK_SECRET_KEY: KEY })).toBeNull();
    expect(resolvePaymentProvider({ LIVE_SITE: "1", PAYSTACK_SECRET_KEY: KEY })).toBeNull();
    expect(resolvePaymentProvider({ ...live, PAYSTACK_SECRET_KEY: KEY, PAYSTACK_ALLOW_TEST: "1" })?.testMode).toBe(true);
    expect(resolvePaymentProvider({ PAYSTACK_SECRET_KEY: KEY })?.testMode).toBe(true);
    expect(resolvePaymentProvider({ ...live, PAYSTACK_SECRET_KEY: " sk_live_x\n" })?.testMode).toBe(false);
  });
  it("a public or malformed key turns card payments off instead of breaking pages", () => {
    expect(resolvePaymentProvider({ PAYSTACK_SECRET_KEY: "pk_live_x" })).toBeNull();
    expect(resolvePaymentProvider({ ...live, PAYMENTS_PROVIDER: "fake" })).toBeNull();
  });
});
