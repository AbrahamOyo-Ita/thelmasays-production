import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { newGuestToken } from "@/lib/guest-token";
import { startInvoiceCheckout } from "@/domain/fin/invoice-checkout";
import { confirmReturn, handlePaymentWebhook, reverifyPendingIntents, runRefunds, settleByReference, startCheckout } from "@/domain/fin/payments";
import { listOnlinePayments } from "@/domain/fin/online-payments";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { ProviderError } from "@/domain/fin/providers/types";
import { adminDb, count, createUser, invoiceBalance, makeInvoice, signedHeaders, userActor } from "./helpers";

const origin = "https://example.test";
const service = { kind: "service" } as const;
const send = (p: FakeProvider, event: object) => {
  const body = JSON.stringify(event);
  return handlePaymentWebhook(p, body, signedHeaders(p.sign(body)));
};
const checkout = (p: FakeProvider, invoiceId: string) => startCheckout({ actor: service, provider: p, invoiceId, idempotencyKey: randomUUID(), callbackUrl: origin });
async function paid(p: FakeProvider, amount = 1_000_000n) {
  const inv = await makeInvoice(amount);
  const { reference } = await checkout(p, inv.invoiceId);
  p.pay(reference);
  expect(await settleByReference(p, reference)).toBe("allocated");
  return { ...inv, reference };
}
async function approvedRefund(invoiceId: string, amount: number) {
  const finance = await createUser("finance_officer");
  const owner = await createUser("owner");
  const id = await withTx(userActor(finance, "aal2"), async (tx) => (await tx.query<{ id: string }>("select fin.fn_request_refund($1, $2, 'Customer cancelled') as id", [invoiceId, amount])).rows[0]!.id);
  await withTx(userActor(owner, "aal2"), (tx) => tx.query("select fin.fn_decide_refund($1, true)", [id]));
  return id;
}
const refundStatus = async (id: string) => (await adminDb().query<{ status: string }>("select status from fin.refunds where id = $1", [id])).rows[0]!.status;

async function payLink(amount: bigint) {
  const inv = await makeInvoice(amount);
  const { token, hash } = newGuestToken();
  await withTx(service, (tx) => tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [inv.invoiceId, hash]));
  const number = (await adminDb().query<{ number: string }>("select number from fin.invoices where id = $1", [inv.invoiceId])).rows[0]!.number;
  return { ...inv, token, number };
}

describe("pay link checkout (D-082)", () => {
  it("charges what the invoice owes and comes back to the same private page", async () => {
    const p = new FakeProvider();
    const l = await payLink(1_500_000n);
    const r = await startInvoiceCheckout({ number: l.number, token: l.token, idempotencyKey: randomUUID(), origin, provider: p, clientSentAmount: 1 });
    expect(r.amountKobo).toBe(1_500_000n);
    expect(p.initialized.get(r.reference)).toMatchObject({ amountKobo: 1_500_000n, callbackUrl: `${origin}/pay/${l.number}?t=${l.token}` });
  });
  it("refuses another invoice's token, and a paid invoice", async () => {
    const p = new FakeProvider();
    const [a, b] = [await payLink(100_000n), await payLink(100_000n)];
    const go = (number: string, token: string) => startInvoiceCheckout({ number, token, idempotencyKey: randomUUID(), origin, provider: p });
    await expect(go(a.number, b.token)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const { reference } = await go(a.number, a.token);
    p.pay(reference);
    await settleByReference(p, reference);
    await expect(go(a.number, a.token)).rejects.toMatchObject({ code: "INVOICE_SETTLED" });
  });
});

describe("coming back from checkout", () => {
  it("settles from Verify at once, and never trusts the URL", async () => {
    const p = new FakeProvider();
    const mine = await makeInvoice(700_000n);
    const other = await makeInvoice(700_000n);
    const { reference } = await checkout(p, mine.invoiceId);
    expect(await confirmReturn(p, mine.invoiceId, reference)).toBe("checking"); // nothing paid yet
    expect(await confirmReturn(p, other.invoiceId, reference)).toBeNull();
    expect(await confirmReturn(p, mine.invoiceId, "PAY-' or 1=1")).toBeNull();
    p.pay(reference);
    expect(await confirmReturn(p, mine.invoiceId, reference)).toBe("paid");
    expect(await confirmReturn(p, mine.invoiceId, reference)).toBe("paid");
    expect((await invoiceBalance(mine.invoiceId)).paid_kobo).toBe("700000");
  });
  it("says a wrong amount is being checked, and a decline failed", async () => {
    const p = new FakeProvider();
    const a = await makeInvoice(700_000n);
    const ra = (await checkout(p, a.invoiceId)).reference;
    p.pay(ra, { amountKobo: 100n });
    expect(await confirmReturn(p, a.invoiceId, ra)).toBe("review");
    const b = await makeInvoice(700_000n);
    const rb = (await checkout(p, b.invoiceId)).reference;
    p.pay(rb, { status: "failed" });
    expect(await confirmReturn(p, b.invoiceId, rb)).toBe("failed");
    // Declined, then the wrong amount on the same checkout: queued, not an error.
    p.pay(rb, { amountKobo: 5n });
    expect(await settleByReference(p, rb)).toBe("amount_mismatch");
  });
});

describe("money that arrives twice or late", () => {
  it("holds a second payment for a person and leaves the invoice paid once", async () => {
    const p = new FakeProvider();
    const { invoiceId } = await makeInvoice(900_000n);
    const first = (await checkout(p, invoiceId)).reference;
    p.pay(first, { status: "failed" });
    await settleByReference(p, first); // declined: a new checkout opens, the old page still works
    const second = (await checkout(p, invoiceId)).reference;
    expect(second).not.toBe(first);
    p.pay(second);
    p.pay(first);
    const results = await Promise.all([settleByReference(p, first), settleByReference(p, second)]);
    expect(results.sort()).toEqual(["allocated", "overpayment"]);
    const b = await invoiceBalance(invoiceId);
    expect(b).toMatchObject({ paid_kobo: "900000", payment_status: "paid" });
    expect(await count("select 1 from fin.payment_exceptions x join fin.payment_intents pi on pi.id = x.intent_id where pi.invoice_id = $1 and x.kind = 'overpayment' and x.status = 'open'", [invoiceId])).toBe(1);
  });
  it("finds a payment made after a decline although its webhook was lost", async () => {
    const p = new FakeProvider();
    const { invoiceId } = await makeInvoice(300_000n);
    const { reference } = await checkout(p, invoiceId);
    p.pay(reference, { status: "failed" });
    await settleByReference(p, reference);
    p.pay(reference);
    await reverifyPendingIntents(p);
    expect((await invoiceBalance(invoiceId)).payment_status).toBe("paid");
  });
  it("ignores charges that are not ours", async () => {
    const p = new FakeProvider();
    const before = await count("select 1 from fin.payment_exceptions");
    expect((await send(p, { event: "charge.success", data: { id: 5551, reference: "T685312322670591" } })).body.result).toBe("ignored");
    expect(await count("select 1 from fin.payment_exceptions")).toBe(before);
  });
});

describe("refunds reach the provider (FND-PAY-09)", () => {
  it("sends an approved refund and completes it", async () => {
    const p = new FakeProvider();
    const { invoiceId } = await paid(p);
    const id = await approvedRefund(invoiceId, 400_000);
    await runRefunds(p);
    expect(await refundStatus(id)).toBe("succeeded");
    expect(p.refunds.get(`refund-${id}`)!.amountKobo).toBe(400_000n);
    expect((await invoiceBalance(invoiceId)).refunded_kobo).toBe("400000");
  });
  it("never refunds twice: a lost answer and parallel workers end in one refund", async () => {
    const p = new FakeProvider();
    const { invoiceId } = await paid(p);
    const id = await approvedRefund(invoiceId, 400_000);
    p.loseNextRefundAnswer = true;
    await runRefunds(p);
    expect(await refundStatus(id)).toBe("processing");
    await Promise.all(Array.from({ length: 10 }, () => runRefunds(p)));
    expect(p.refunds.size).toBe(1);
    expect(await refundStatus(id)).toBe("succeeded");
    expect((await invoiceBalance(invoiceId)).refunded_kobo).toBe("400000");
  });
  it("follows a slow refund through its webhook, trusting the provider and not the body", async () => {
    const p = new FakeProvider();
    const { invoiceId, reference } = await paid(p);
    const id = await approvedRefund(invoiceId, 400_000);
    p.nextRefundStatus = "needs_attention";
    await runRefunds(p);
    await runRefunds(p);
    expect(await count("select 1 from core.domain_events where type = 'refund.needs_attention' and aggregate_id = $1", [id])).toBe(1);
    const event = (n: number) => ({ event: "refund.processed", data: { status: "processed", transaction_reference: reference, n } });
    await send(p, event(1));
    expect(await refundStatus(id)).toBe("processing");
    p.refunds.get(`refund-${id}`)!.status = "processed";
    expect((await send(p, event(2))).body.result).toBe("refund:processed");
    expect(await refundStatus(id)).toBe("succeeded");
  });
  it("fails a refund the provider refuses, and keeps trying when the key is wrong", async () => {
    const p = new FakeProvider();
    const { invoiceId } = await paid(p);
    const id = await approvedRefund(invoiceId, 400_000);
    p.refundError = new ProviderError("bad key", false, 401);
    await runRefunds(p);
    expect(await refundStatus(id)).toBe("processing");
    p.refundError = new ProviderError("refused", false, 400);
    await runRefunds(p);
    expect(await refundStatus(id)).toBe("failed");
    expect((await invoiceBalance(invoiceId)).payment_status).toBe("paid");
  });
});

describe("chargebacks", () => {
  it("opens, then takes the money off the invoice when lost, once", async () => {
    const p = new FakeProvider();
    const { invoiceId, reference } = await paid(p);
    const id = Math.floor(Math.random() * 1e9);
    const event = (type: string) => ({ event: `charge.dispute.${type}`, data: { id, transaction: { reference }, reference } });
    p.disputes.set(String(id), { reference, status: "open", amountKobo: 1_000_000n });
    expect((await send(p, event("create"))).body.result).toBe("dispute:open");
    expect((await invoiceBalance(invoiceId)).payment_status).toBe("disputed");
    p.disputes.set(String(id), { reference, status: "lost", amountKobo: 1_000_000n });
    await send(p, event("resolve"));
    await send(p, event("remind"));
    expect(await invoiceBalance(invoiceId)).toMatchObject({ payment_status: "refunded", refunded_kobo: "1000000" });
    expect(await count("select 1 from fin.refunds where invoice_id = $1", [invoiceId])).toBe(1);
  });
});

describe("staff view", () => {
  it("shows online payments to finance and nothing to a manager without it", async () => {
    const p = new FakeProvider();
    const { reference } = await paid(p);
    const finance = userActor(await createUser("finance_officer"), "aal2") as Parameters<typeof listOnlinePayments>[0];
    const manager = userActor(await createUser("unit_manager", "crystal-clean"), "aal2") as Parameters<typeof listOnlinePayments>[0];
    expect((await listOnlinePayments(finance)).recent.some((r) => r.reference === reference && r.status === "succeeded")).toBe(true);
    expect((await listOnlinePayments(manager)).recent).toEqual([]);
  });
});
