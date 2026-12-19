import "server-only";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { startCheckout } from "@/domain/fin/payments";
import type { PaymentProvider } from "@/domain/fin/providers";

export type CoachingSessionType = {
  id: string; key: string; name: string; description: string; duration_minutes: number;
  mode: "virtual" | "in_person"; fee_kobo: string | null; minimum_notice_minutes: number;
  buffer_before_minutes: number; buffer_after_minutes: number; hold_minutes: number;
  prep_notes: string; cancellation_policy: string; reschedule_cutoff_hours: number; enquiry_only: boolean;
};

export async function listCoachingSessionTypes(): Promise<CoachingSessionType[]> {
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<CoachingSessionType>("select * from core.fn_public_coaching_session_types()");
    return rows;
  });
}

export async function listCoachingSlots(typeId: string, after: Date, limit = 12): Promise<string[]> {
  return withTx({ kind: "service" }, async (tx) => {
    const type = await tx.query<CoachingSessionType>("select * from core.fn_public_coaching_session_types() where id=$1", [typeId]);
    const session = type.rows[0];
    if (!session || session.enquiry_only || session.fee_kobo === null) return [];
    const { rows } = await tx.query<{ slot_start: Date }>(
      `select slot_start from ops.fn_nearest_open_slots((select id from ops.resources where key='thelma'),$1,
        (select id from core.business_units where slug='coaching'),$2,$3,$4,$5,$6)`,
      [after, session.duration_minutes, limit, session.buffer_before_minutes, session.buffer_after_minutes,
        session.minimum_notice_minutes],
    );
    return rows.map((r) => r.slot_start.toISOString());
  });
}

export async function holdCoachingSlot(typeId: string, startsAt: Date, key: string): Promise<{
  reservationId: string; expiresAt: string;
}> {
  return withTx({ kind: "service" }, async (tx) => {
    const type = await tx.query<CoachingSessionType>("select * from core.fn_public_coaching_session_types() where id=$1", [typeId]);
    const session = type.rows[0];
    if (!session || session.enquiry_only || session.fee_kobo === null) {
      throw new DomainError("VALIDATION_FAILED", "Choose a session available for booking.");
    }
    if (startsAt.getTime() < Date.now() + session.minimum_notice_minutes * 60_000) {
      throw new DomainError("BOOKING_SLOT_UNAVAILABLE", "Choose a later time for this session.");
    }
    const held = await tx.query<{ id: string }>(
      `select ops.fn_hold_reservation(
        (select id from ops.resources where key='thelma'),
        (select id from core.business_units where slug='coaching'),
        'coaching',$1,$2,$3,$4,$5,$6) id`,
      [startsAt, new Date(startsAt.getTime() + session.duration_minutes * 60_000),
        session.buffer_before_minutes, session.buffer_after_minutes, session.hold_minutes, key],
    );
    const { rows } = await tx.query<{ id: string; expires_at: Date }>(
      "select id,expires_at from ops.resource_reservations where id=$1", [held.rows[0]!.id]);
    return { reservationId: rows[0]!.id, expiresAt: rows[0]!.expires_at.toISOString() };
  });
}

export async function checkoutCoaching(args: {
  typeId: string; reservationId: string; name: string; email: string; phone?: string;
  idempotencyKey: string; provider: PaymentProvider; callbackUrl: string;
}): Promise<{ bookingId: string; reference: string; authorizationUrl: string }> {
  const created = await withTx({ kind: "service" }, async (tx) => {
    const type = await tx.query<{ key: string }>("select key from ops.coaching_session_types where id=$1 and active", [args.typeId]);
    if (!type.rows[0]) throw new DomainError("NOT_FOUND", "Session type not found.");
    const intake = await tx.query<{ enquiry_id: string }>(
      `select enquiry_id from crm.fn_intake_enquiry('coaching',$1,'web_form',$2,$3,$4,$5::jsonb,'{}',$6)`,
      [type.rows[0].key, args.name, args.email, args.phone ?? null,
        JSON.stringify({ sessionTypeId: args.typeId }), args.idempotencyKey],
    );
    const booking = await tx.query<{ id: string }>("select ops.fn_create_coaching_booking($1,$2,$3,$4) id",
      [intake.rows[0]!.enquiry_id, args.typeId, args.reservationId, args.idempotencyKey]);
    const { rows } = await tx.query<{ reference: string; deposit_invoice_id: string | null }>(
      "select reference,deposit_invoice_id from ops.bookings where id=$1", [booking.rows[0]!.id],
    );
    return { bookingId: booking.rows[0]!.id, invoiceId: rows[0]!.deposit_invoice_id,
      reference: rows[0]!.reference };
  });
  if (!created.invoiceId) return { bookingId: created.bookingId, reference: created.reference,
    authorizationUrl: args.callbackUrl };
  const payment = await startCheckout({ actor: { kind: "service" }, provider: args.provider,
    invoiceId: created.invoiceId, idempotencyKey: args.idempotencyKey, callbackUrl: args.callbackUrl });
  return { bookingId: created.bookingId, reference: created.reference,
    authorizationUrl: payment.authorizationUrl };
}
