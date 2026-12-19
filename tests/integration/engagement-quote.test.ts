import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { newGuestToken } from "@/lib/guest-token";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { startGuestCheckout } from "@/domain/ops/guest-payment";
import { settleByReference } from "@/domain/fin/payments";
import { adminDb } from "./helpers";

describe("engagements reuse Phase A quotes and bookings", () => {
  it("accepts fee, travel, accommodation and per diem with a deposit, then confirms the held event", async () => {
    const provider = new FakeProvider();
    const { token, hash } = newGuestToken();
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const unit = await tx.query<{ id: string }>("select id from core.business_units where slug='compere'");
      await tx.query(`insert into ops.quote_terms_settings(business_unit_id,deposit_mode,deposit_percent,quote_valid_days)
        values($1,'percentage',50,7) on conflict(business_unit_id) do update set deposit_mode='percentage',deposit_percent=50,quote_valid_days=7`,
        [unit.rows[0]!.id]);
      const key = randomUUID();
      const details = { organiser: "Event organiser", organisation: "Example Ltd", eventName: "Awards night", eventType: "Awards",
        startsAt: "2027-03-03T10:00:00+01:00", endsAt: "2027-03-03T12:00:00+01:00", venue: "Example Hall",
        city: "Calabar", audienceSize: 300, budgetRange: "To discuss", recordingPermission: false, travelRequired: true };
      const intake = await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id,reference from crm.fn_intake_enquiry('compere','event','web_form','Event organiser',$1,null,$2::jsonb,'{}',$3)",
        [`${key}@example.test`, JSON.stringify(details), key],
      );
      const e = intake.rows[0]!;
      await tx.query("select ops.fn_record_engagement_request($1,$2::jsonb)", [e.enquiry_id, JSON.stringify(details)]);
      await tx.query("select core.fn_issue_guest_token('enquiry',$1,$2)", [e.enquiry_id, hash]);
      const held = await tx.query<{ id: string }>("select ops.fn_hold_engagement($1,60,30,$2) id", [e.enquiry_id, randomUUID()]);
      const quote = await tx.query<{ id: string }>("select ops.fn_create_quote($1,$2) id", [e.enquiry_id, randomUUID()]);
      for (const [kind, label, amount] of [
        ["service", "Event fee", 10000000], ["transport", "Travel", 2000000],
        ["extra", "Accommodation", 3000000], ["extra", "Per diem", 1000000],
      ] as const) await tx.query("select ops.fn_add_quote_line($1,$2::ops.catalogue_kind,$3,1,$4)", [quote.rows[0]!.id, kind, label, amount]);
      await tx.query("select ops.fn_quote_transition($1,'sent')", [quote.rows[0]!.id]);
      return { ...e, reservationId: held.rows[0]!.id, quoteId: quote.rows[0]!.id };
    });
    const quote = await adminDb().query<{ total_kobo: string; deposit_kobo: string }>(
      "select total_kobo,deposit_kobo from ops.quotes where id=$1", [setup.quoteId]);
    expect(quote.rows[0]).toEqual({ total_kobo: "16000000", deposit_kobo: "8000000" });
    const accepted = await withTx({ kind: "anon" }, async (tx) => {
      const { rows } = await tx.query<{ booking_id: string; deposit_invoice_id: string }>(
        "select * from core.fn_accept_guest_quote($1,$2,$3)", [setup.reference, hash, randomUUID()]);
      return rows[0]!;
    });
    const checkout = await startGuestCheckout({ reference: setup.reference, token, invoiceId: accepted.deposit_invoice_id,
      idempotencyKey: randomUUID(), origin: "https://example.test", provider });
    provider.pay(checkout.reference);
    await settleByReference(provider, checkout.reference);
    const result = await adminDb().query<{ booking_status: string; reservation_status: string }>(
      `select b.status::text booking_status,r.status::text reservation_status from ops.bookings b
       join ops.resource_reservations r on r.booking_id=b.id where b.id=$1`, [accepted.booking_id]);
    expect(result.rows[0]).toEqual({ booking_status: "confirmed", reservation_status: "confirmed" });
  });
});
