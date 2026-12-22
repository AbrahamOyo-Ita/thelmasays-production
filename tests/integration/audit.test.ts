import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { actionLabel, cleanAuditFilters, listAudit, metadataSummary } from "@/domain/audit/log";
import { getTransfer, issuePayLink, submitTransfer } from "@/domain/fin/bank-transfers";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, makeInvoice, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }, aal: "aal1" | "aal2" = "aal2"): UserActor => ({ ...(userActor(u, aal) as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const count = async (sql: string, p: unknown[]) => Number((await adminDb().query<{ n: string }>(sql, p)).rows[0]!.n);

describe("audit (FND-AUD-01, FND-AUD-03)", () => {
  it("records a status change, a role change and a private file view, once each", async () => {
    const owner = actorOf(await createUser("owner", undefined, "Audit Owner"));
    // Status change: an enquiry moves.
    const enquiryId = (await adminDb().query<{ enquiry_id: string }>("select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Audit Guest', $1, null)",
      [`${randomUUID().slice(0, 8)}@example.test`])).rows[0]!.enquiry_id;
    await withTx(owner, (tx) => tx.query("select crm.fn_enquiry_transition($1, 'in_progress')", [enquiryId]));
    expect(await count("select count(*) as n from audit.log where action = 'enquiry.status_changed' and target_id = $1 and metadata ->> 'to' = 'in_progress' and actor_id = $2", [enquiryId, owner.userId])).toBe(1);

    // Role change: a role is granted.
    const staff = await createUser();
    const before = await count("select count(*) as n from audit.log where action like 'role.%' and actor_id = $1", [owner.userId]);
    const unitId = (await adminDb().query<{ id: string }>("select id from core.business_units where slug = 'training'")).rows[0]!.id;
    await withTx(owner, (tx) => tx.query("select core.fn_grant_membership($1, 'trainer', $2)", [staff.id, unitId]));
    expect(await count("select count(*) as n from audit.log where action like 'role.%' and actor_id = $1", [owner.userId])).toBe(before + 1);

    // Private file view: opening a receipt.
    const inv = await makeInvoice(1_000_000n, { email: `${randomUUID().slice(0, 8)}@example.test` });
    const number = (await adminDb().query<{ number: string }>("select number from fin.invoices where id = $1", [inv.invoiceId])).rows[0]!.number;
    const link = new URL(await issuePayLink(owner, number, "https://x.test"));
    const store = memoryStore();
    const t = await submitTransfer({ number, token: link.searchParams.get("t")!, file: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), claimedKobo: null, paidOn: null, payerName: null, idempotencyKey: randomUUID() },
      { store, sendEmail: async () => {}, origin: "https://x.test" });
    const transferId = (await adminDb().query<{ id: string }>("select id from fin.bank_transfers where reference = $1", [t.reference])).rows[0]!.id;
    await getTransfer(owner, transferId, store);
    expect(await count("select count(*) as n from audit.log where action = 'bank_transfer.receipt_viewed' and target_id = $1 and actor_id = $2", [transferId, owner.userId])).toBe(1);
  });

  it("the owner filters by person, action and date; people without audit.read see nothing", async () => {
    const owner = actorOf(await createUser("owner", undefined, "Filter Owner"));
    const enquiryId = (await adminDb().query<{ enquiry_id: string }>("select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Filter Guest', $1, null)",
      [`${randomUUID().slice(0, 8)}@example.test`])).rows[0]!.enquiry_id;
    await withTx(owner, (tx) => tx.query("select crm.fn_enquiry_transition($1, 'in_progress')", [enquiryId]));

    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
    const page = await listAudit(owner, { actor: owner.userId, action: "enquiry", from: today, to: today });
    expect(page.allowed).toBe(true);
    expect(page.rows.length).toBeGreaterThanOrEqual(1);
    expect(page.rows.every((r) => r.action.startsWith("enquiry.") && r.actorName === "Filter Owner")).toBe(true);
    expect(page.actions).toContain("enquiry");
    expect((await listAudit(owner, { actor: owner.userId, from: "2020-01-01", to: "2020-01-02" })).rows).toEqual([]);

    const manager = actorOf(await createUser("unit_manager", "crystal-clean"), "aal1");
    expect(await listAudit(manager, {})).toMatchObject({ allowed: false, rows: [] });
  });
});

describe("audit helpers", () => {
  it("drops malformed filters and labels actions", () => {
    expect(cleanAuditFilters({ actor: "x'; drop", unit: "nope", action: "Bad Action", from: "18/12/2026" })).toMatchObject({ actor: null, unit: null, action: null, from: null });
    expect(cleanAuditFilters({ from: "2026-12-18" }).from).toBe("2026-12-18T00:00:00+01:00");
    expect(actionLabel("bank_transfer.approved")).toBe("Bank transfer approved");
    expect(metadataSummary({ received_kobo: 6000000, role: "trainer", nested: { a: 1 } })).toBe("received kobo: ₦60,000 · role: trainer");
  });
});
