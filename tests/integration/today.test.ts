import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { liveToday } from "@/domain/rpt/today-live";
import type { UserActor } from "@/lib/auth/actor";
import { adminDb, closeAdmin, createUser, makeInvoice, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal2") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: null });

async function intake(unit: string, service = "deep") {
  const { rows } = await adminDb().query<{ enquiry_id: string; reference: string }>(
    "select enquiry_id, reference from crm.fn_intake_enquiry($1, $2, 'web_form', 'Today Test', $3, null)",
    [unit, service, `${randomUUID().slice(0, 8)}@example.test`],
  );
  return rows[0]!;
}

async function pay(invoiceId: string, amountKobo: bigint) {
  const db = adminDb();
  const { rows } = await db.query<{ business_unit_id: string }>("select business_unit_id from fin.invoices where id = $1", [invoiceId]);
  const tx = await db.query<{ id: string }>(
    `insert into fin.payment_transactions (business_unit_id, provider, provider_transaction_id, reference, amount_kobo, currency, status, paid_at, verified_at)
     values ($1, 'fake', $2, $3, $4, 'NGN', 'succeeded', now(), now()) returning id`,
    [rows[0]!.business_unit_id, randomUUID(), `PAY-${randomUUID().slice(0, 8).toUpperCase()}`, amountKobo.toString()],
  );
  await db.query("insert into fin.payment_allocations (transaction_id, invoice_id, amount_kobo) values ($1, $2, $3)", [tx.rows[0]!.id, invoiceId, amountKobo.toString()]);
  return tx.rows[0]!.id;
}

describe("Today view from real records (D-033)", () => {
  it("shows the owner real collections, outstanding money and a refund to approve", async () => {
    const owner = actorOf(await createUser("owner", undefined, "Owner Today"));
    const before = await liveToday(owner);
    const inv = await makeInvoice(10_000_000n);
    const txId = await pay(inv.invoiceId, 6_000_000n);
    await adminDb().query(
      "insert into fin.refunds (transaction_id, invoice_id, business_unit_id, amount_kobo, currency, reason) select $1, id, business_unit_id, 1000000, 'NGN', 'Cancelled within policy' from fin.invoices where id = $2",
      [txId, inv.invoiceId],
    );
    // Needs you lists the oldest five; make this one the oldest so leftovers from other suites do not hide it.
    await adminDb().query("update fin.refunds set created_at = now() - interval '30 days' where transaction_id = $1", [txId]);
    const after = await liveToday(owner);

    expect(after.mode).toBe("live");
    expect(BigInt(after.collections!.todayKobo) - BigInt(before.collections!.todayKobo)).toBe(6_000_000n);
    expect(BigInt(after.collections!.outstandingKobo) - BigInt(before.collections!.outstandingKobo)).toBe(4_000_000n);
    expect(after.trend.series.map((s) => s.key)).toEqual(["collections", "enquiries", "won"]);
    const refund = after.needsYou.find((n) => n.kind === "Refund approval" && n.amountKobo === "1000000");
    expect(refund?.approvable).toBe(true);
    expect(after.activity.some((a) => a.text.startsWith("Payment verified"))).toBe(true);
  });

  it("hides money from staff without finance access instead of showing zeros", async () => {
    const manager = actorOf(await createUser("unit_manager", "crystal-clean", "CC Manager"));
    const t = await liveToday(manager);
    expect(t.collections).toBeNull();
    expect(t.trend.series.map((s) => s.key)).toEqual(["enquiries", "won"]);
    expect(t.kpis.some((k) => k.money)).toBe(false);
    expect(t.needsYou.some((n) => n.kind === "Refund approval" || n.kind === "Payment exception")).toBe(false);
    expect(t.units.map((u) => u.slug)).toEqual(["crystal-clean"]);
  });

  it("counts a new enquiry and lists only the viewer's businesses", async () => {
    const manager = actorOf(await createUser("unit_manager", "crystal-clean", "CC Manager 2"));
    const coach = actorOf(await createUser("coach", "coaching", "Coach Today"));
    const before = await liveToday(manager);
    const e = await intake("crystal-clean");
    const after = await liveToday(manager);
    const kpi = (d: typeof after) => Number(d.kpis.find((k) => k.key === "enquiries")!.value);
    expect(kpi(after) - kpi(before)).toBe(1);
    expect(after.activity.some((a) => a.text === `New enquiry ${e.reference}`)).toBe(true);
    const coachView = await liveToday(coach);
    expect(coachView.activity.some((a) => a.text.includes(e.reference))).toBe(false);
    expect(coachView.nextUp.some((n) => n.title.includes(e.reference))).toBe(false);
  });

  it("puts an overdue enquiry in Needs you with a link to it", async () => {
    const manager = actorOf(await createUser("unit_manager", "crystal-clean", "CC Manager 3"));
    const e = await intake("crystal-clean", "office");
    await adminDb().query("update crm.enquiries set due_at = now() - interval '5 minutes' where id = $1", [e.enquiry_id]);
    const t = await liveToday(manager);
    const item = t.needsYou.find((n) => n.id === `enquiry:${e.enquiry_id}`);
    expect(item).toMatchObject({ kind: "Overdue reply", href: `/admin/enquiries/${e.enquiry_id}`, approvable: false });
  });
});
