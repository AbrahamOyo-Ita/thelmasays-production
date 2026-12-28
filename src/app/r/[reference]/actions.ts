"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";
import { hashGuestToken } from "@/lib/guest-token";

export type GuestActionState = { ok: boolean; message: string; at: number } | null;
const state = (ok: boolean, message: string): GuestActionState => ({ ok, message, at: Date.now() });
const base = z.object({ reference: z.string().regex(/^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{5}$/),
  token: z.string().length(43), key: z.uuid() });

async function run(form: FormData, fn: (reference: string, hash: Buffer, key: string) => Promise<string>): Promise<GuestActionState> {
  const parsed = base.safeParse({ reference: form.get("reference"), token: form.get("token"), key: form.get("key") });
  const hash = parsed.success ? hashGuestToken(parsed.data.token) : null;
  if (!parsed.success || !hash) return state(false, "This private link is not valid. Open it again from your message.");
  try {
    const message = await fn(parsed.data.reference, hash, parsed.data.key);
    revalidatePath(`/r/${parsed.data.reference}`);
    return state(true, message);
  } catch (error) {
    return state(false, fromDatabaseError(error).message);
  }
}

export async function acceptGuestQuote(_: GuestActionState, form: FormData): Promise<GuestActionState> {
  return run(form, async (reference, hash, key) => {
    await withTx({ kind: "anon" }, (tx) => tx.query("select * from core.fn_accept_guest_quote($1, $2, $3)", [reference, hash, key]));
    return "Quote accepted. Your invoice is ready.";
  });
}

export async function requestGuestChange(_: GuestActionState, form: FormData): Promise<GuestActionState> {
  const parsed = z.object({ kind: z.enum(["reschedule","cancel"]), reason: z.string().trim().min(5).max(500),
    start: z.string().optional(), end: z.string().optional() }).safeParse({
    kind: form.get("kind"), reason: form.get("reason"), start: form.get("start") || undefined, end: form.get("end") || undefined,
  });
  if (!parsed.success) return state(false, "Add a reason and a valid time, then try again.");
  const toIso = (v?: string) => v ? new Date(`${v}:00+01:00`).toISOString() : null;
  let start: string | null, end: string | null;
  try { start = toIso(parsed.data.start); end = toIso(parsed.data.end); }
  catch { return state(false, "Choose a valid date and time."); }
  return run(form, async (reference, hash, key) => {
    await withTx({ kind: "anon" }, (tx) => tx.query(
      "select core.fn_request_booking_change($1, $2, $3::ops.change_kind, $4, $5, $6, $7)",
      [reference, hash, parsed.data.kind, parsed.data.reason, start, end, key],
    ));
    return "Request sent. A manager will review it.";
  });
}

export async function submitGuestReview(_: GuestActionState, form: FormData): Promise<GuestActionState> {
  const parsed = z.object({ rating: z.coerce.number().int().min(1).max(5),
    body: z.string().trim().max(2000) }).safeParse({ rating: form.get("rating"), body: form.get("body") ?? "" });
  if (!parsed.success) return state(false, "Choose a rating from one to five.");
  return run(form, async (reference, hash, key) => {
    await withTx({ kind: "anon" }, (tx) => tx.query("select core.fn_submit_guest_review($1, $2, $3, $4, $5)",
      [reference, hash, parsed.data.rating, parsed.data.body, key]));
    return "Thank you. Your review is in.";
  });
}

export async function openGuestDispute(_: GuestActionState, form: FormData): Promise<GuestActionState> {
  const parsed = z.string().trim().min(5).max(500).safeParse(form.get("reason"));
  if (!parsed.success) return state(false, "Tell us what happened.");
  return run(form, async (reference, hash) => {
    await withTx({ kind: "anon" }, (tx) => tx.query("select core.fn_open_guest_dispute($1, $2, $3)",
      [reference, hash, parsed.data]));
    return "Your dispute is open. A manager will contact you.";
  });
}
