import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { settleByReference, startCheckout } from "@/domain/fin/payments";
import { newGuestToken } from "@/lib/guest-token";
import { adminDb, count, createUser } from "../integration/helpers";

async function booking(email: string, key: string) {
  return withTx({ kind: "service" }, async (tx) => {
    const e = await tx.query<{ enquiry_id: string }>(
      "select enquiry_id from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Guest', $1, null, '{}', '{}', $2)",
      [email, key],
    );
    const b = await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
    return b.rows[0]!.id;
  });
}

describe("Phase A concurrency", () => {
  it("parallel managers assigning one person to overlapping jobs have exactly one winner", async () => {
    const staff = await createUser("field_staff", "crystal-clean");
    const a = await booking(`${randomUUID()}@example.test`, randomUUID());
    const b = await booking(`${randomUUID()}@example.test`, randomUUID());
    await adminDb().query("update ops.bookings set status = 'confirmed', scheduled_start_at = '2027-01-20 09:00+01', scheduled_end_at = '2027-01-20 12:00+01' where id = any($1::uuid[])", [[a, b]]);
    const results = await Promise.allSettled([a, b].map((id) => withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_assign_staff($1, $2, '2027-01-20 09:00+01', '2027-01-20 12:00+01', $3)",
      [id, staff.id, randomUUID()],
    ))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await count("select 1 from ops.booking_assignments where staff_id = $1", [staff.id])).toBe(1);
  });

  it("parallel replay of a verified deposit confirms only once", async () => {
    const provider = new FakeProvider();
    const { token, hash } = newGuestToken();
    void token;
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const e = await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id, reference from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Guest', $1, null, '{}', '{}', $2)",
        [`${randomUUID()}@example.test`, randomUUID()],
      );
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [e.rows[0]!.enquiry_id, hash]);
      const b = await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
      const q = await tx.query<{ id: string }>("select ops.fn_create_quote($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
      await tx.query("select ops.fn_add_quote_line($1, 'service', 'Office clean', 1, 12000000)", [q.rows[0]!.id]);
      await tx.query("select ops.fn_set_booking_schedule($1, '2027-01-20 09:00+01', '2027-01-20 12:00+01')", [b.rows[0]!.id]);
      await tx.query("select ops.fn_quote_transition($1, 'sent')", [q.rows[0]!.id]);
      return { bookingId: b.rows[0]!.id, reference: e.rows[0]!.reference };
    });
    const accepted = await withTx({ kind: "anon" }, async (tx) => {
      const { rows } = await tx.query<{ deposit_invoice_id: string }>("select * from core.fn_accept_guest_quote($1, $2, $3)", [setup.reference, hash, randomUUID()]);
      return rows[0]!;
    });
    const checkout = await startCheckout({ actor: { kind: "service" }, provider, invoiceId: accepted.deposit_invoice_id,
      idempotencyKey: randomUUID(), callbackUrl: "https://example.test/return" });
    provider.pay(checkout.reference);
    await Promise.all(Array.from({ length: 20 }, () => settleByReference(provider, checkout.reference)));
    expect(await count("select 1 from core.domain_events where type = 'booking.confirmed' and aggregate_id = $1", [setup.bookingId])).toBe(1);
  });
});
