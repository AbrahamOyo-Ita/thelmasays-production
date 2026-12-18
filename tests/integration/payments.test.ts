import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { handlePaymentWebhook, reverifyPendingIntents, startCheckout } from "@/domain/fin/payments";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { adminDb, count, createUser, invoiceBalance, makeInvoice, signedHeaders, userActor } from "./helpers";

const callbackUrl = "https://example.test/return";

async function checkout(provider: FakeProvider, invoiceId: string) {
  return startCheckout({ actor: { kind: "service" }, provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl });
}

async function deliver(provider: FakeProvider, body: string, signature = provider.sign(body)) {
  return handlePaymentWebhook(provider, body, signedHeaders(signature));
}

describe("checkout (FND-PAY-03)", () => {
  it("uses the invoice amount and records a client-sent amount as ignored", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const result = await startCheckout({
      actor: { kind: "service" },
      provider,
      invoiceId,
      idempotencyKey: randomUUID(),
      callbackUrl,
      clientSentAmount: 100,
    });
    expect(result.amountKobo).toBe(6_000_000n);
    expect(provider.initialized.get(result.reference)?.amountKobo).toBe(6_000_000n);
    expect(await count("select 1 from fin.payment_exceptions where kind = 'client_amount_ignored' and received_amount_kobo = 100")).toBe(1);
  });

  it("lets the customer pay their own invoice and nobody else's", async () => {
    const provider = new FakeProvider();
    const ada = await createUser();
    const stranger = await createUser();
    const { invoiceId } = await makeInvoice(2_500_000n, { email: ada.email });
    await withTx(userActor(ada), (tx) => tx.query("select crm.fn_link_my_customer()"));

    const mine = await startCheckout({ actor: userActor(ada), provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl });
    expect(mine.amountKobo).toBe(2_500_000n);

    const theirs = startCheckout({ actor: userActor(stranger), provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl });
    await expect(theirs).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("replays the same Idempotency-Key and rejects it for another invoice", async () => {
    const provider = new FakeProvider();
    const a = await makeInvoice(1_000_000n);
    const b = await makeInvoice(1_000_000n);
    const key = randomUUID();
    const first = await startCheckout({ actor: { kind: "service" }, provider, invoiceId: a.invoiceId, idempotencyKey: key, callbackUrl });
    const again = await startCheckout({ actor: { kind: "service" }, provider, invoiceId: a.invoiceId, idempotencyKey: key, callbackUrl });
    expect(again.reference).toBe(first.reference);
    await expect(
      startCheckout({ actor: { kind: "service" }, provider, invoiceId: b.invoiceId, idempotencyKey: key, callbackUrl }),
    ).rejects.toBeInstanceOf(DomainError);
  });
});

describe("webhook (FND-PAY-04, 05, 07)", () => {
  it("rejects a bad signature with 401 and changes nothing", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const { reference } = await checkout(provider, invoiceId);
    const tx = provider.pay(reference);
    const body = provider.webhookBody(tx);
    const outcome = await deliver(provider, body, "0".repeat(128));
    expect(outcome.status).toBe(401);
    expect(provider.verifyCalls).toBe(0);
    expect((await invoiceBalance(invoiceId)).payment_status).toBe("pending");
  });

  it("settles from Verify, not the webhook body, and ignores replays", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const { reference } = await checkout(provider, invoiceId);
    const body = provider.webhookBody(provider.pay(reference)); // body says amount 1

    const first = await deliver(provider, body);
    expect(first).toEqual({ status: 200, body: { received: true, result: "allocated" } });
    const balance = await invoiceBalance(invoiceId);
    expect(balance.payment_status).toBe("paid");
    expect(balance.paid_kobo).toBe("6000000");

    const replay = await deliver(provider, body);
    expect(replay.status).toBe(200);
    expect(replay.body.result).toMatch(/^duplicate/);
    expect(provider.verifyCalls).toBe(1);
    expect(await count("select 1 from fin.payment_allocations where invoice_id = $1", [invoiceId])).toBe(1);
  });

  it("sends an amount mismatch to the exception queue and never fulfils", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const { reference } = await checkout(provider, invoiceId);
    const body = provider.webhookBody(provider.pay(reference, { amountKobo: 600_000n }));
    const outcome = await deliver(provider, body);
    expect(outcome.body.result).toBe("amount_mismatch");
    expect((await invoiceBalance(invoiceId)).paid_kobo).toBe("0");
    expect(await count("select 1 from core.domain_events where type = 'payment.succeeded' and aggregate_id = $1", [invoiceId])).toBe(0);
  });

  it("sends a currency mismatch to the exception queue", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const { reference } = await checkout(provider, invoiceId);
    const outcome = await deliver(provider, provider.webhookBody(provider.pay(reference, { currency: "USD" })));
    expect(outcome.body.result).toBe("currency_mismatch");
  });

  it("acknowledges events it does not handle", async () => {
    const provider = new FakeProvider();
    const body = JSON.stringify({ event: "subscription.create", data: { id: 99 } });
    expect(await deliver(provider, body)).toEqual({ status: 200, body: { received: true, result: "ignored" } });
  });
});

describe("re-verify job (FND-PAY-08)", () => {
  it("settles a pending payment whose webhook never arrived", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(3_000_000n);
    const { reference, intentId } = await checkout(provider, invoiceId);
    provider.pay(reference);
    await adminDb().query("update fin.payment_intents set created_at = now() - interval '11 minutes' where id = $1", [intentId]);
    const result = await reverifyPendingIntents(provider);
    expect(result.settled).toBeGreaterThanOrEqual(1);
    expect((await invoiceBalance(invoiceId)).payment_status).toBe("paid");
  });
});
