import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { newGuestToken } from "@/lib/guest-token";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { settleByReference, startCheckout } from "@/domain/fin/payments";
import { adminDb, createUser, userActor } from "./helpers";

describe("Phase A cancellation policy", () => {
  it("creates a policy-calculated pending refund when a manager approves a paid cancellation", async () => {
    const manager = await createUser("unit_manager", "crystal-clean", "Cancellation Manager");
    const { hash } = newGuestToken();
    const provider = new FakeProvider();
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const e = await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id, reference from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Cancel Guest', $1, null)",
        [`${randomUUID()}@example.test`],
      );
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [e.rows[0]!.enquiry_id, hash]);
      const b = await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
      const q = await tx.query<{ id: string }>("select ops.fn_create_quote($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
      await tx.query("select ops.fn_add_quote_line($1, 'service', 'Office clean', 1, 12000000)", [q.rows[0]!.id]);
      await tx.query("select ops.fn_set_booking_schedule($1, '2027-01-20 09:00+01', '2027-01-20 12:00+01')", [b.rows[0]!.id]);
      await tx.query("select ops.fn_quote_transition($1, 'sent')", [q.rows[0]!.id]);
      return { bookingId: b.rows[0]!.id, reference: e.rows[0]!.reference };
    });
    const accepted = await withTx({ kind: "anon" }, (tx) => tx.query<{ deposit_invoice_id: string }>(
      "select * from core.fn_accept_guest_quote($1, $2, $3)", [setup.reference, hash, randomUUID()],
    ));
    const checkout = await startCheckout({ actor: { kind: "service" }, provider,
      invoiceId: accepted.rows[0]!.deposit_invoice_id, idempotencyKey: randomUUID(), callbackUrl: "https://example.test" });
    provider.pay(checkout.reference);
    await settleByReference(provider, checkout.reference);
    expect((await adminDb().query("select status from ops.bookings where id = $1", [setup.bookingId])).rows[0]?.status).toBe("confirmed");

    const change = await withTx({ kind: "anon" }, (tx) => tx.query<{ id: string }>(
      "select core.fn_request_booking_change($1, $2, 'cancel', 'Please cancel this clean', null, null, $3) as id",
      [setup.reference, hash, randomUUID()],
    ));
    await expect(withTx(userActor(manager), (tx) => tx.query(
      "select ops.fn_decide_booking_change($1, true, 'Approved under policy')", [change.rows[0]!.id],
    ))).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await withTx(userActor(manager), (tx) => tx.query(
      "select ops.fn_save_cancellation_policy((select id from core.business_units where slug = 'crystal-clean'), 24, 50)",
    ));
    await withTx(userActor(manager), (tx) => tx.query("select ops.fn_decide_booking_change($1, true, 'Approved under policy')", [change.rows[0]!.id]));
    const refund = await adminDb().query<{ amount_kobo: string; status: string; requested_by: string }>(
      "select amount_kobo, status::text, requested_by from fin.refunds where invoice_id = $1", [accepted.rows[0]!.deposit_invoice_id],
    );
    expect(refund.rows).toEqual([{ amount_kobo: "3000000", status: "requested", requested_by: manager.id }]);
    expect((await adminDb().query("select status from ops.bookings where id = $1", [setup.bookingId])).rows[0]?.status).toBe("cancelled");
  });
});
