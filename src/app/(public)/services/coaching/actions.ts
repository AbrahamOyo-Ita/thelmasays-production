"use server";

import { z } from "@/lib/zod";
import { fromDatabaseError } from "@/lib/db/errors";
import { absoluteUrl } from "@/lib/site";
import { withTx } from "@/lib/db/server";
import { getPaymentProvider } from "@/domain/fin/providers";
import { listCoachingSlots, holdCoachingSlot, checkoutCoaching } from "@/domain/ops/coaching";
import { guestStatusPath, newGuestToken } from "@/lib/guest-token";
import { emailConfigured, sendEmail } from "@/lib/email";
import { coachingEnquiryReceived, sendConfirmation } from "@/domain/ntf/confirmations";

const uuid = z.uuid();
const isoDate = z.iso.datetime({ offset: true });

export async function availableCoachingSlots(input: unknown) {
  const parsed = z.object({ typeId: uuid, after: isoDate }).safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Choose a session to see open times." };
  try {
    return { ok: true as const, slots: await listCoachingSlots(parsed.data.typeId, new Date(parsed.data.after)) };
  } catch (error) {
    console.error("coaching slots failed", fromDatabaseError(error).code);
    return { ok: false as const, message: "Open times are unavailable just now. Try again in a minute." };
  }
}

export async function reserveCoachingSlot(input: unknown) {
  const parsed = z.object({ typeId: uuid, startsAt: isoDate, idempotencyKey: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Choose an open time and try again." };
  try {
    return { ok: true as const, ...await holdCoachingSlot(parsed.data.typeId,
      new Date(parsed.data.startsAt), parsed.data.idempotencyKey) };
  } catch (error) {
    const converted = fromDatabaseError(error);
    if (converted.code === "BOOKING_SLOT_UNAVAILABLE") {
      return { ok: false as const, message: "That time was just taken. Here are the nearest open times." };
    }
    console.error("coaching hold failed", converted.code);
    return { ok: false as const, message: "We could not reserve that time. Choose another open time." };
  }
}

export async function payForCoaching(input: unknown) {
  const parsed = z.object({ typeId: uuid, reservationId: uuid, name: z.string().trim().min(2).max(120),
    email: z.email(), phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(), idempotencyKey: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Check your contact details and try again." };
  const provider = getPaymentProvider();
  if (!provider) return { ok: false as const, message: "Online payment is unavailable. Contact us to arrange your session." };
  try {
    const result = await checkoutCoaching({ ...parsed.data, provider,
      callbackUrl: absoluteUrl("/payments/return") });
    return { ok: true as const, ...result };
  } catch (error) {
    const converted = fromDatabaseError(error);
    console.error("coaching checkout failed", converted.code);
    return { ok: false as const, message: converted.code === "RESERVATION_EXPIRED"
      ? "Your reservation expired. Choose another time."
      : "We could not start payment. Try again or contact us." };
  }
}

export async function requestCoachingEnquiry(input: unknown) {
  const parsed = z.object({ typeId: uuid, name: z.string().trim().min(2).max(120),
    email: z.email(), phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(),
    idempotencyKey: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Check your contact details and try again." };
  try {
    const { token, hash } = newGuestToken();
    const result = await withTx({ kind: "service" }, async (tx) => {
      const type = await tx.query<{ key: string }>(
        "select key from ops.coaching_session_types where id=$1 and active and enquiry_only", [parsed.data.typeId]);
      if (!type.rows[0]) throw new Error("Session type unavailable");
      const { rows } = await tx.query<{ enquiry_id: string; reference: string; created: boolean }>(
        `select enquiry_id, reference, created from crm.fn_intake_enquiry('coaching',$1,'web_form',$2,$3,$4,$5::jsonb,'{}',$6)`,
        [type.rows[0].key, parsed.data.name, parsed.data.email, parsed.data.phone ?? null,
          JSON.stringify({ sessionTypeId: parsed.data.typeId }), parsed.data.idempotencyKey],
      );
      // FND-ID-02: a private status link for the enquiry, fresh on every call.
      await tx.query("select core.fn_issue_guest_token('enquiry',$1,$2)", [rows[0]!.enquiry_id, hash]);
      return rows[0]!;
    });
    const statusPath = guestStatusPath(result.reference, token);
    if (result.created && emailConfigured()) {
      await sendConfirmation(sendEmail, coachingEnquiryReceived({ to: parsed.data.email, name: parsed.data.name,
        reference: result.reference, statusUrl: absoluteUrl(statusPath) }));
    }
    return { ok: true as const, reference: result.reference, statusPath };
  } catch (error) {
    console.error("coaching enquiry failed", fromDatabaseError(error).code);
    return { ok: false as const, message: "We could not send your enquiry just now. Please try again." };
  }
}
