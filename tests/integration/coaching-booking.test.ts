import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { startCheckout, handlePaymentWebhook } from "@/domain/fin/payments";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { holdCoachingSlot, checkoutCoaching } from "@/domain/ops/coaching";
import { adminDb, signedHeaders } from "./helpers";

async function makeCoachingBooking(start: string, end: string) {
  const key = randomUUID();
  const type = await adminDb().query<{ id: string }>(
    `insert into ops.coaching_session_types(key,name,duration_minutes,mode,fee_kobo,fee_approved,minimum_notice_minutes)
     values ($1,'Test coaching session',60,'virtual',5000000,true,0) returning id`, [key],
  );
  const sessionTypeId = type.rows[0]!.id;
  const result = await withTx({ kind: "service" }, async (tx) => {
    const ids = await tx.query<{ resource_id: string; unit_id: string }>(
      "select r.id resource_id, u.id unit_id from ops.resources r, core.business_units u where r.key='thelma' and u.slug='coaching'",
    );
    const { resource_id, unit_id } = ids.rows[0]!;
    await tx.query(`insert into ops.availability_rules(resource_id,weekday,local_start,local_end)
      values ($1,3,'09:00','17:00'),($1,4,'09:00','17:00')
      on conflict (resource_id,weekday,local_start,local_end) do nothing`, [resource_id]);
    const hold = await tx.query<{ id: string }>(
      "select ops.fn_hold_reservation($1,$2,'coaching',$3,$4,0,0,15,$5) id",
      [resource_id, unit_id, start, end, randomUUID()],
    );
    const enquiry = await tx.query<{ enquiry_id: string }>(
      `select enquiry_id from crm.fn_intake_enquiry('coaching',$1,'web_form','Test Client',$2,null,'{}','{}',$3)`,
      [key, `${key}@example.test`, randomUUID()],
    );
    const booking = await tx.query<{ id: string }>(
      "select ops.fn_create_coaching_booking($1,$2,$3,$4) id",
      [enquiry.rows[0]!.enquiry_id, sessionTypeId, hold.rows[0]!.id, randomUUID()],
    );
    const invoice = await tx.query<{ invoice_id: string }>(
      "select deposit_invoice_id invoice_id from ops.bookings where id=$1", [booking.rows[0]!.id],
    );
    return { bookingId: booking.rows[0]!.id, reservationId: hold.rows[0]!.id, invoiceId: invoice.rows[0]!.invoice_id };
  });
  return result;
}

async function pay(invoiceId: string) {
  const provider = new FakeProvider();
  const checkout = await startCheckout({ actor: { kind: "service" }, provider, invoiceId,
    idempotencyKey: randomUUID(), callbackUrl: "https://example.test/return" });
  const body = provider.webhookBody(provider.pay(checkout.reference));
  return handlePaymentWebhook(provider, body, signedHeaders(provider.sign(body)));
}

describe("coaching booking payment", () => {
  it("uses the public service path to reserve, intake, invoice and start checkout", async () => {
    const typeKey = randomUUID();
    const created = await adminDb().query<{ id: string }>(
      `insert into ops.coaching_session_types(key,name,duration_minutes,mode,fee_kobo,fee_approved,minimum_notice_minutes)
       values ($1,'Public path test',60,'virtual',5000000,true,0) returning id`, [typeKey],
    );
    const resource = await adminDb().query<{ id: string }>("select id from ops.resources where key='thelma'");
    await adminDb().query(`insert into ops.availability_rules(resource_id,weekday,local_start,local_end)
      values ($1,3,'09:00','17:00') on conflict (resource_id,weekday,local_start,local_end) do nothing`, [resource.rows[0]!.id]);
    const typeId = created.rows[0]!.id;
    const held = await holdCoachingSlot(typeId, new Date("2027-02-10T14:00:00Z"), randomUUID());
    const provider = new FakeProvider();
    const result = await checkoutCoaching({ typeId, reservationId: held.reservationId,
      name: "Public Client", email: `${typeKey}@example.test`, idempotencyKey: randomUUID(), provider,
      callbackUrl: "https://example.test/return" });
    expect(result.authorizationUrl).toContain("https://");
    const replay = await adminDb().query<{ n: string }>("select count(*)::text n from ops.bookings where id=$1 and kind='coaching'", [result.bookingId]);
    expect(replay.rows[0]!.n).toBe("1");
    const reminders = await adminDb().query<{ type: string; payload: { reminder_24_at: string; reminder_1_at: string } }>(
      "select type,payload from core.domain_events where aggregate_id=$1 and type='coaching.reminders_scheduled'",
      [result.bookingId]);
    expect(reminders.rows).toHaveLength(1);
    expect(new Date(reminders.rows[0]!.payload.reminder_1_at).getTime()).toBe(
      new Date("2027-02-10T14:00:00Z").getTime() - 60 * 60_000);
    await adminDb().query("update ops.coaching_booking_details set reminder_1_at=reminder_1_at+interval '30 minutes' where booking_id=$1", [result.bookingId]);
    const changes = await adminDb().query<{ type: string }>(
      "select type from core.domain_events where aggregate_id=$1 and type like 'coaching.reminders_%' order by occurred_at,id", [result.bookingId]);
    expect(changes.rows.map((r) => r.type)).toContain("coaching.reminders_cancelled");
    expect(changes.rows.filter((r) => r.type === "coaching.reminders_scheduled")).toHaveLength(2);
  });

  it("confirms the held reservation and existing booking after verified payment", async () => {
    const made = await makeCoachingBooking("2027-02-10 10:00+01", "2027-02-10 11:00+01");
    expect((await pay(made.invoiceId)).body.result).toBe("allocated");
    const result = await adminDb().query<{ booking_status: string; reservation_status: string }>(
      `select b.status::text booking_status, r.status::text reservation_status
       from ops.bookings b join ops.resource_reservations r on r.booking_id=b.id where b.id=$1`, [made.bookingId],
    );
    expect(result.rows[0]).toEqual({ booking_status: "confirmed", reservation_status: "confirmed" });
  });

  it("opens Resolution when verified payment arrives after the hold expires", async () => {
    const made = await makeCoachingBooking("2027-02-11 10:00+01", "2027-02-11 11:00+01");
    await adminDb().query("update ops.resource_reservations set expires_at=now()-interval '1 minute' where id=$1", [made.reservationId]);
    await withTx({ kind: "service" }, (tx) => tx.query("select ops.fn_expire_due_reservations(100)"));
    expect((await pay(made.invoiceId)).body.result).toBe("allocated");
    const result = await adminDb().query<{ booking_status: string; reservation_status: string; tasks: string }>(
      `select b.status::text booking_status, r.status::text reservation_status,
        (select count(*)::text from ops.coaching_resolution_tasks t where t.booking_id=b.id) tasks
       from ops.bookings b join ops.resource_reservations r on r.booking_id=b.id where b.id=$1`, [made.bookingId],
    );
    expect(result.rows[0]).toEqual({ booking_status: "awaiting_payment", reservation_status: "resolution", tasks: "1" });
  });

  it("records no-show as a terminal coaching outcome", async () => {
    const made = await makeCoachingBooking("2027-02-10 12:00+01", "2027-02-10 13:00+01");
    await pay(made.invoiceId);
    await adminDb().query("update ops.bookings set scheduled_start_at=now()-interval '2 hours', scheduled_end_at=now()-interval '1 hour' where id=$1", [made.bookingId]);
    await withTx({ kind: "service" }, (tx) => tx.query("select ops.fn_finish_coaching_booking($1,true)", [made.bookingId]));
    const result = await adminDb().query<{ status: string }>("select status::text from ops.bookings where id=$1", [made.bookingId]);
    expect(result.rows[0]!.status).toBe("no_show");
    await expect(withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_booking_transition($1,'completed')", [made.bookingId])))
      .rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });
});
