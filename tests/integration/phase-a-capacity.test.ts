import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { newGuestToken } from "@/lib/guest-token";
import { settleByReference, startCheckout } from "@/domain/fin/payments";
import { unassignCleaner } from "@/domain/ops/bookings";
import { adminDb, count, createUser, userActor } from "./helpers";

async function booking(email: string) {
  return withTx({ kind: "service" }, async (tx) => {
    const e = await tx.query<{ enquiry_id: string }>(
      "select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Capacity Guest', $1, null)", [email],
    );
    const b = await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
    return { enquiryId: e.rows[0]!.enquiry_id, id: b.rows[0]!.id };
  });
}

describe("Phase A concurrent capacity and payment", () => {
  it("lets exactly one of 50 overlapping requests from two managers assign a cleaner", async () => {
    const managerA = await createUser("unit_manager", "crystal-clean", "Manager A");
    const managerB = await createUser("unit_manager", "crystal-clean", "Manager B");
    const cleaner = await createUser("field_staff", "crystal-clean", "Clean Staff");
    const first = await booking(`${randomUUID()}@example.test`);
    const second = await booking(`${randomUUID()}@example.test`);
    await adminDb().query(
      "update ops.bookings set status = 'confirmed', scheduled_start_at = '2027-01-20 09:00+01', scheduled_end_at = '2027-01-20 13:00+01' where id = any($1::uuid[])",
      [[first.id, second.id]],
    );
    const assign = (actor: ReturnType<typeof userActor>, id: string) => withTx(actor, (tx) => tx.query(
      "select ops.fn_assign_staff($1, $2, '2027-01-20 09:00+01', '2027-01-20 13:00+01', $3)",
      [id, cleaner.id, randomUUID()],
    ));
    const results = await Promise.allSettled(Array.from({ length: 50 }, (_, i) =>
      assign(userActor(i % 2 ? managerA : managerB), i % 2 ? first.id : second.id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(49);
    expect(await count("select 1 from ops.booking_assignments where staff_id = $1 and cancelled_at is null", [cleaner.id])).toBe(1);
  });

  it("removes a cleaner, frees their time, and refuses field staff and started jobs (CLN-008)", async () => {
    const manager = userActor(await createUser("unit_manager", "crystal-clean", "Manager C"));
    const cleaner = await createUser("field_staff", "crystal-clean", "Swap Staff");
    const first = await booking(`${randomUUID()}@example.test`);
    const second = await booking(`${randomUUID()}@example.test`);
    await adminDb().query(
      "update ops.bookings set status = 'confirmed', scheduled_start_at = '2027-01-21 09:00+01', scheduled_end_at = '2027-01-21 13:00+01' where id = any($1::uuid[])",
      [[first.id, second.id]],
    );
    const assign = async (id: string) => (await withTx(manager, (tx) => tx.query<{ id: string }>(
      "select ops.fn_assign_staff($1, $2, '2027-01-21 09:00+01', '2027-01-21 13:00+01', $3) as id", [id, cleaner.id, randomUUID()]))).rows[0]!.id;
    const assignment = await assign(first.id);
    await expect(assign(second.id)).rejects.toThrow();

    await expect(unassignCleaner(userActor(cleaner), first.id, assignment)).rejects.toThrow();
    await expect(unassignCleaner(manager, second.id, assignment)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await unassignCleaner(manager, first.id, assignment);
    expect((await withTx(userActor(cleaner), (tx) => tx.query("select * from ops.fn_my_jobs()"))).rows).toHaveLength(0);
    await expect(unassignCleaner(manager, first.id, assignment)).rejects.toMatchObject({ code: "NOT_FOUND" });

    const moved = await assign(second.id);
    await adminDb().query("update ops.bookings set status = 'in_progress' where id = $1", [second.id]);
    await expect(unassignCleaner(manager, second.id, moved)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });

  it("confirms once when the same deposit settlement is replayed 50 ways", async () => {
    const provider = new FakeProvider();
    const b = await booking(`${randomUUID()}@example.test`);
    const { hash } = newGuestToken();
    const reference = await withTx({ kind: "service" }, async (tx) => {
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [b.enquiryId, hash]);
      const q = await tx.query<{ id: string }>("select ops.fn_create_quote($1, $2) as id", [b.enquiryId, randomUUID()]);
      await tx.query("select ops.fn_add_quote_line($1, 'service', 'Office clean', 1, 12000000)", [q.rows[0]!.id]);
      await tx.query("select ops.fn_set_booking_schedule($1, '2027-01-20 09:00+01', '2027-01-20 12:00+01')", [b.id]);
      await tx.query("select ops.fn_quote_transition($1, 'sent')", [q.rows[0]!.id]);
      const row = await tx.query<{ reference: string }>("select reference from crm.enquiries where id = $1", [b.enquiryId]);
      return row.rows[0]!.reference;
    });
    const accepted = await withTx({ kind: "anon" }, (tx) => tx.query<{ deposit_invoice_id: string }>(
      "select * from core.fn_accept_guest_quote($1, $2, $3)", [reference, hash, randomUUID()],
    ));
    const invoiceId = accepted.rows[0]!.deposit_invoice_id;
    const checkout = await startCheckout({ actor: { kind: "service" }, provider, invoiceId,
      idempotencyKey: randomUUID(), callbackUrl: "https://example.test/r/return" });
    provider.pay(checkout.reference);
    await Promise.allSettled(Array.from({ length: 50 }, () => settleByReference(provider, checkout.reference)));
    expect((await adminDb().query("select status from ops.bookings where id = $1", [b.id])).rows[0]?.status).toBe("confirmed");
    expect(await count("select 1 from core.domain_events where type = 'booking.confirmed' and aggregate_id = $1", [b.id])).toBe(1);
  });
});
