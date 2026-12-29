import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { approveTransfer, getGuestInvoice, getTransfer, issuePayLink, listTransfers, rejectTransfer, saveBankAccount, submitTransfer } from "@/domain/fin/bank-transfers";
import { liveToday } from "@/domain/rpt/today-live";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, invoiceBalance, makeInvoice, userActor } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";
const jpg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(200).fill(7)]);
const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal2") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });

async function setup(amountKobo = 6_000_000n) {
  const owner = actorOf(await createUser("owner", undefined, "Thelma Owner"));
  const customerEmail = `${randomUUID().slice(0, 8)}@example.test`;
  const inv = await makeInvoice(amountKobo, { email: customerEmail });
  const { rows } = await adminDb().query<{ number: string }>("select number from fin.invoices where id = $1", [inv.invoiceId]);
  const link = await issuePayLink(owner, rows[0]!.number, origin);
  const url = new URL(link);
  return { owner, inv, number: rows[0]!.number, token: url.searchParams.get("t")!, link, customerEmail };
}

function deps() {
  const sent: EmailMessage[] = [];
  return { store: memoryStore(), sendEmail: vi.fn(async (m: EmailMessage) => void sent.push(m)), origin, sent };
}

describe("bank transfer with receipt (FND-PAY-10, D-034)", () => {
  it("shows the bill and the bank accounts on the pay link, and nothing with a wrong token", async () => {
    const s = await setup();
    await saveBankAccount(s.owner, { id: null, unitId: null, bank: "Test Bank", name: "ThelmaSays Ltd", number: "0123456789", active: true });
    expect(s.link).toMatch(new RegExp(`^${origin}/pay/INV-\\d{4}-\\d{6}\\?t=[\\w-]{43}$`));
    const g = await getGuestInvoice(s.number, s.token);
    expect(g).toMatchObject({ number: s.number, outstandingKobo: "6000000", paymentStatus: "unpaid" });
    expect(g!.accounts.some((a) => a.number === "0123456789")).toBe(true);
    expect(await getGuestInvoice(s.number, "a".repeat(43))).toBeNull();
    expect(await getGuestInvoice(s.number, undefined)).toBeNull();
  });

  it("upload → staff told → still unpaid → approve the real amount → paid, Today updated, customer emailed", async () => {
    const s = await setup();
    const d = deps();
    const before = await liveToday(s.owner);
    const r = await submitTransfer({ number: s.number, token: s.token, file: jpg(), claimedKobo: 6_000_000n, paidOn: null, payerName: "Ada", idempotencyKey: randomUUID() }, d);
    expect(r.reference).toMatch(/^TRF-[2-9A-Z]{7}$/);
    expect(d.store.files.size).toBe(1);
    expect(d.sent.some((m) => m.subject.startsWith("Receipt uploaded: ₦60,000") && m.text.includes(`${origin}/admin/finance/transfers/`))).toBe(true);
    expect((await invoiceBalance(s.inv.invoiceId)).payment_status).toBe("unpaid");
    // D-077: the customer gets their own copy straight away, with the link they used.
    const received = d.sent.find((m) => m.to === s.customerEmail && m.subject === `We have your transfer receipt for ${s.number}`);
    expect(received?.text).toContain("₦60,000");
    expect(received?.text).toContain(s.link);

    const { waiting } = await listTransfers(s.owner);
    const t = waiting.find((w) => w.reference === r.reference)!;
    expect(t).toMatchObject({ status: "submitted", claimedKobo: "6000000", expectedKobo: "6000000", payerName: "Ada" });
    const detail = await getTransfer(s.owner, t.id, d.store);
    expect(detail?.receiptUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(detail?.canApprove).toBe(true);
    expect((await liveToday(s.owner)).needsYou.some((n) => n.id === `transfer:${t.id}`)).toBe(true);

    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
    const res = await approveTransfer(s.owner, { id: t.id, receivedKobo: 6_000_000n, receivedOn: today, bankReference: "NIP123", note: null }, d);
    expect(res).toEqual({ allocatedKobo: 6_000_000n, excessKobo: 0n });
    expect((await invoiceBalance(s.inv.invoiceId)).payment_status).toBe("paid");
    const after = await liveToday(s.owner);
    expect(BigInt(after.collections!.todayKobo) - BigInt(before.collections!.todayKobo)).toBe(6_000_000n);
    const mail = d.sent.find((m) => m.to === s.customerEmail && m.subject.startsWith("Payment confirmed"))!;
    expect(mail.subject).toBe(`Payment confirmed: ₦60,000 for ${s.number}`);
    expect(mail.text).toContain(`${origin}/pay/${s.number}?t=`);
    expect((await getGuestInvoice(s.number, s.token))!.transfers[0]).toMatchObject({ status: "approved", receivedKobo: "6000000" });
  });

  it("a double tap stores one transfer; a bad file is refused before anything is saved", async () => {
    const s = await setup();
    const d = deps();
    const key = randomUUID();
    const input = { number: s.number, token: s.token, file: jpg(), claimedKobo: null, paidOn: null, payerName: null, idempotencyKey: key };
    const [a, b] = await Promise.all([submitTransfer(input, d), submitTransfer(input, d)]);
    expect(a.reference).toBe(b.reference);
    expect([a.replay, b.replay].sort()).toEqual([false, true]);
    await expect(submitTransfer({ ...input, idempotencyKey: randomUUID(), file: new TextEncoder().encode("<svg onload=alert(1)>") }, d)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const { rows } = await adminDb().query("select count(*)::int as n from fin.bank_transfers where invoice_id = $1", [s.inv.invoiceId]);
    expect(rows[0].n).toBe(1);
  });

  it("rejecting tells the customer why and how to try again; the invoice stays unpaid", async () => {
    const s = await setup(2_000_000n);
    const d = deps();
    const r = await submitTransfer({ number: s.number, token: s.token, file: jpg(), claimedKobo: null, paidOn: null, payerName: null, idempotencyKey: randomUUID() }, d);
    const id = (await listTransfers(s.owner)).waiting.find((w) => w.reference === r.reference)!.id;
    await rejectTransfer(s.owner, { id, reason: "No transfer of this amount reached our account" }, d);
    expect((await invoiceBalance(s.inv.invoiceId)).payment_status).toBe("unpaid");
    const mail = d.sent.find((m) => m.to === s.customerEmail && m.subject === `We could not confirm your transfer for ${s.number}`)!;
    expect(mail.text).toContain("Reason: No transfer of this amount reached our account");
    expect((await getGuestInvoice(s.number, s.token))!.transfers[0]).toMatchObject({ status: "rejected", note: "No transfer of this amount reached our account" });
  });

  it("two people approving at once record one payment", async () => {
    const s = await setup(3_000_000n);
    const d = deps();
    const fin = actorOf(await createUser("finance_officer", "crystal-clean", "Finance Two"));
    const r = await submitTransfer({ number: s.number, token: s.token, file: jpg(), claimedKobo: null, paidOn: null, payerName: null, idempotencyKey: randomUUID() }, d);
    const id = (await listTransfers(s.owner)).waiting.find((w) => w.reference === r.reference)!.id;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
    const results = await Promise.allSettled([s.owner, fin].map((a) => approveTransfer(a, { id, receivedKobo: 3_000_000n, receivedOn: today, bankReference: null, note: null }, d)));
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await invoiceBalance(s.inv.invoiceId)).paid_kobo).toBe("3000000");
  });
});
