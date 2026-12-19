import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { claimAndLoadPortal, payLinkForMyInvoice } from "@/domain/crm/portal";
import { customerUnreadCount, listCustomerInbox, markCustomerInboxRead } from "@/domain/ntf/inbox";
import { runNotificationWorker } from "@/domain/ntf/worker";
import type { UserActor } from "@/lib/auth/actor";
import { hashGuestToken } from "@/lib/guest-token";
import { adminDb, closeAdmin, count, makeInvoice } from "./helpers";

afterAll(closeAdmin);

async function account(email: string, confirmed = true): Promise<UserActor> {
  const { rows } = await adminDb().query<{ id: string }>(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, ${confirmed ? "now()" : "null"}, '{"full_name":"Ada Portal"}') returning id`,
    [email],
  );
  return { kind: "user", userId: rows[0]!.id, email, aal: "aal1", authenticatedAt: Date.now() };
}

async function drain() {
  const send = vi.fn(async () => ({ kind: "accepted" as const }));
  for (let i = 0; i < 20; i++) {
    const r = await runNotificationWorker({ sendPush: send, alert: vi.fn(async () => {}) }, { eventLimit: 500, pushLimit: 500 });
    if (r.routed === 0 && r.failedEvents === 0) return;
  }
}

describe("customer accounts (FND-ID-01, FND-ID-03)", () => {
  it("a confirmed email claims guest records, sees only its own, and pays its own invoice", async () => {
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const first = await makeInvoice(4_500_000n, { email });
    const second = await makeInvoice(2_000_000n, { email: email.toUpperCase() });
    const stranger = await makeInvoice(1_000_000n);

    const ada = await account(email);
    const portal = await claimAndLoadPortal(ada);
    expect(portal.enquiries).toHaveLength(2);
    expect(portal.invoices.map((i) => i.id).sort()).toEqual([first.invoiceId, second.invoiceId].sort());
    expect(portal.invoices.find((i) => i.id === first.invoiceId)).toMatchObject({ outstandingKobo: "4500000", paymentStatus: "unpaid" });
    expect(JSON.stringify(portal)).not.toContain(stranger.invoiceId);
    // The oldest guest record is linked; the claim is audited.
    expect((await adminDb().query("select user_id from crm.customers where id = $1", [first.customerId])).rows[0]!.user_id).toBe(ada.userId);
    expect(await count("select count(*) from audit.log where action = 'customer.claimed' and target_id = $1", [first.customerId])).toBe(1);

    const path = await payLinkForMyInvoice(ada, first.invoiceId);
    const url = new URL(path, "https://x.test");
    expect(url.pathname).toMatch(/^\/pay\/INV-\d{4}-\d{6}$/);
    expect(await count("select count(*) from core.guest_tokens where record_id = $1 and token_hash = $2", [first.invoiceId, hashGuestToken(url.searchParams.get("t"))])).toBe(1);
    await expect(payLinkForMyInvoice(ada, stranger.invoiceId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("an unconfirmed email sees nothing and claims nothing", async () => {
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const guest = await makeInvoice(3_000_000n, { email });
    const pending = await account(email, false);
    await expect(claimAndLoadPortal(pending)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(payLinkForMyInvoice(pending, guest.invoiceId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await adminDb().query("select user_id from crm.customers where id = $1", [guest.customerId])).rows[0]!.user_id).toBeNull();
  });

  it("after claiming, new invoices reach the customer's Updates inbox", async () => {
    await drain();
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const guest = await makeInvoice(3_000_000n, { email });
    const ada = await account(email);
    await claimAndLoadPortal(ada);
    await adminDb().query(
      `select fin.fn_issue_invoice(fin.fn_create_order((select id from core.business_units where slug = 'crystal-clean'), $1, 'Balance', 'booking', $2), 'balance', 1500000)`,
      [guest.customerId, randomUUID()],
    );
    await drain();
    const inbox = await listCustomerInbox(ada);
    expect(inbox.items.map((n) => n.title)).toContain("New invoice. Crystal Clean.");
    expect(inbox.unread).toBeGreaterThan(0);
    expect(JSON.stringify(inbox.items)).not.toContain(email);
    await markCustomerInboxRead(ada);
    expect(await customerUnreadCount(ada)).toBe(0);
  });
});
