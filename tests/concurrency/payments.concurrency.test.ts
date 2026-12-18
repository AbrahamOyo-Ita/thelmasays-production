import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { handlePaymentWebhook, settleByReference, startCheckout } from "@/domain/fin/payments";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { count, createUser, invoiceBalance, makeInvoice, signedHeaders, userActor } from "../integration/helpers";

const N = 50;
const callbackUrl = "https://example.test/return";

describe(`concurrency: ${N} parallel requests`, () => {
  it("the same webhook delivered 50 times at once allocates exactly once", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const { reference } = await startCheckout({ actor: { kind: "service" }, provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl });
    const body = provider.webhookBody(provider.pay(reference));
    const results = await Promise.all(Array.from({ length: N }, () => handlePaymentWebhook(provider, body, signedHeaders(provider.sign(body)))));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(await count("select 1 from fin.payment_allocations where invoice_id = $1", [invoiceId])).toBe(1);
    expect((await invoiceBalance(invoiceId)).paid_kobo).toBe("6000000");
    expect(await count("select 1 from core.domain_events where type = 'payment.succeeded' and aggregate_id = $1", [invoiceId])).toBe(1);
  });

  it("50 parallel settlements of one provider transaction (webhook + cron + callback) allocate once", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(4_000_000n);
    const { reference } = await startCheckout({ actor: { kind: "service" }, provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl });
    provider.pay(reference);
    const results = await Promise.all(Array.from({ length: N }, () => settleByReference(provider, reference)));
    expect(results.filter((r) => r === "allocated")).toHaveLength(1);
    expect(await count("select 1 from fin.payment_transactions where reference = $1", [reference])).toBe(1);
  });

  it("50 parallel checkouts for one invoice open one live intent", async () => {
    const provider = new FakeProvider();
    const { invoiceId } = await makeInvoice(6_000_000n);
    const results = await Promise.allSettled(
      Array.from({ length: N }, () => startCheckout({ actor: { kind: "service" }, provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl })),
    );
    const ok = results.filter((r) => r.status === "fulfilled").map((r) => (r as PromiseFulfilledResult<{ reference: string }>).value);
    expect(ok.length).toBe(N);
    expect(new Set(ok.map((r) => r.reference)).size).toBe(1);
    expect(await count("select 1 from fin.payment_intents where invoice_id = $1", [invoiceId])).toBe(1);
  });

  it("50 parallel refunds never exceed what was paid", async () => {
    const provider = new FakeProvider();
    const finance = await createUser("finance_officer");
    const { invoiceId } = await makeInvoice(1_000_000n);
    const { reference } = await startCheckout({ actor: { kind: "service" }, provider, invoiceId, idempotencyKey: randomUUID(), callbackUrl });
    provider.pay(reference);
    await settleByReference(provider, reference);

    const results = await Promise.allSettled(
      Array.from({ length: N }, () =>
        withTx(userActor(finance, "aal2"), (tx) => tx.query("select fin.fn_request_refund($1, 100000, 'Concurrency test')", [invoiceId])),
      ),
    );
    const accepted = results.filter((r) => r.status === "fulfilled").length;
    const rejected = results.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason?.code);
    expect(accepted).toBe(10);
    expect(new Set(rejected)).toEqual(new Set(["REFUND_EXCEEDS_BALANCE"]));
    expect(await count("select 1 from fin.refunds where invoice_id = $1", [invoiceId])).toBe(10);
  });

  it("50 parallel form submissions with one Idempotency-Key create one enquiry", async () => {
    const key = randomUUID();
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const results = await Promise.all(
      Array.from({ length: N }, () =>
        withTx({ kind: "service" }, async (tx) => {
          const { rows } = await tx.query<{ enquiry_id: string }>(
            "select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'deep_clean', 'web_form', 'Ada', $1, null, '{}', '{}', $2)",
            [email, key],
          );
          return rows[0]!.enquiry_id;
        }),
      ),
    );
    expect(new Set(results).size).toBe(1);
    expect(await count("select 1 from crm.enquiries where idempotency_key = $1", [key])).toBe(1);
    expect(await count("select 1 from crm.customers where email = $1", [email])).toBe(1);
  });
});
