import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { settleByReference } from "@/domain/fin/payments";
import { startGuestCheckout } from "@/domain/ops/guest-payment";
import { newGuestToken } from "@/lib/guest-token";
import { adminDb, count, createUser, userActor } from "./helpers";

describe("Phase A Crystal Clean acceptance", () => {
  it("takes an office clean from request through ₦120,000 quote and ₦60,000 deposit to one confirmed booking", async () => {
    const provider = new FakeProvider();
    const staff = await createUser("field_staff", "crystal-clean", "Field Ada");
    const { token, hash } = newGuestToken();
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const intake = await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id, reference from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Customer Ada', $1, '+2348031234567', $2::jsonb, '{}', $3)",
        [`${randomUUID().slice(0, 8)}@example.test`, JSON.stringify({ preferredDate: "2027-01-20", area: "Calabar Municipal", address: "12 Example Street", landmark: "Market" }), randomUUID()],
      );
      const e = intake.rows[0]!;
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [e.enquiry_id, hash]);
      const booking = await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.enquiry_id, randomUUID()]);
      const quote = await tx.query<{ id: string }>("select ops.fn_create_quote($1, $2) as id", [e.enquiry_id, randomUUID()]);
      await tx.query("select ops.fn_add_quote_line($1, 'service', 'Office clean', 1, 12000000)", [quote.rows[0]!.id]);
      await tx.query("select ops.fn_set_booking_schedule($1, '2027-01-20 09:00+01', '2027-01-20 12:00+01')", [booking.rows[0]!.id]);
      await tx.query("select ops.fn_quote_transition($1, 'sent')", [quote.rows[0]!.id]);
      return { ...e, bookingId: booking.rows[0]!.id, quoteId: quote.rows[0]!.id };
    });

    const accepted = await withTx({ kind: "anon" }, async (tx) => {
      const { rows } = await tx.query<{ booking_id: string; deposit_invoice_id: string; order_id: string }>(
        "select * from core.fn_accept_guest_quote($1, $2, $3)",
        [setup.reference, hash, randomUUID()],
      );
      return rows[0]!;
    });
    const invoices = await adminDb().query<{ kind: string; amount_kobo: string }>(
      "select kind::text, amount_kobo from fin.invoices where order_id = $1 order by amount_kobo", [accepted.order_id],
    );
    expect(invoices.rows).toEqual([{ kind: "deposit", amount_kobo: "6000000" }, { kind: "balance", amount_kobo: "6000000" }]);
    expect((await adminDb().query("select status from ops.bookings where id = $1", [setup.bookingId])).rows[0]?.status).toBe("awaiting_payment");

    await expect(startGuestCheckout({ reference: setup.reference, token: "wrong", invoiceId: accepted.deposit_invoice_id,
      idempotencyKey: randomUUID(), origin: "https://example.test", provider })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const checkout = await startGuestCheckout({ reference: setup.reference, token, invoiceId: accepted.deposit_invoice_id,
      idempotencyKey: randomUUID(), origin: "https://example.test", provider });
    expect(provider.initialized.get(checkout.reference)?.amountKobo).toBe(6_000_000n);
    provider.pay(checkout.reference);
    await settleByReference(provider, checkout.reference);
    expect((await adminDb().query("select status from ops.bookings where id = $1", [setup.bookingId])).rows[0]?.status).toBe("confirmed");
    expect((await adminDb().query("select payment_status from fin.order_payment_status where order_id = $1", [accepted.order_id])).rows[0]?.payment_status).toBe("partially_paid");
    expect(await count("select 1 from core.domain_events where type = 'booking.confirmed' and aggregate_id = $1", [setup.bookingId])).toBe(1);

    await withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_assign_staff($1, $2, '2027-01-20 09:00+01', '2027-01-20 12:00+01', $3)",
      [setup.bookingId, staff.id, randomUUID()],
    ));
    const assigned = await withTx(userActor(staff), (tx) => tx.query("select * from ops.fn_my_jobs()"));
    expect(assigned.rows).toHaveLength(1);
    expect(assigned.rows[0]).toMatchObject({ booking_id: setup.bookingId, customer_first_name: "Customer" });
    expect(JSON.stringify(assigned.rows[0])).not.toContain("example.test");
    expect(JSON.stringify(assigned.rows[0])).not.toContain("+2348031234567");
  });
});
