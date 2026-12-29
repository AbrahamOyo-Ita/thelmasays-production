"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";
import { unassignCleaner } from "@/domain/ops/bookings";
import { getJobPhotoStorage } from "@/domain/ops/photo-storage";

export type BookingActionState = { ok: boolean; message: string; at: number } | null;
const state = (ok: boolean, message: string): BookingActionState => ({ ok, message, at: Date.now() });
const uuid = z.uuid();
async function run(id: string, fn: (actor: Extract<Awaited<ReturnType<typeof getStaffSession>>, { mode: "live" }>["actor"]) => Promise<string>): Promise<BookingActionState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return state(false, "Sign in to update this booking.");
  try {
    const message = await fn(session.actor);
    revalidatePath(`/admin/operations/${id}`);
    revalidatePath(`/admin/operations/jobs/${id}`);
    revalidatePath("/admin/operations");
    return state(true, message);
  } catch (error) { return state(false, fromDatabaseError(error).message); }
}

export async function scheduleBooking(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = z.object({ id: uuid, start: z.string().min(10), end: z.string().min(10) }).safeParse({
    id: form.get("id"), start: form.get("start"), end: form.get("end"),
  });
  if (!parsed.success) return state(false, "Choose a start and end time.");
  let start: Date, end: Date;
  try { start = new Date(`${parsed.data.start}:00+01:00`); end = new Date(`${parsed.data.end}:00+01:00`); }
  catch { return state(false, "Choose a valid time."); }
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return state(false, "Choose a valid time.");
  return run(parsed.data.id, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_set_booking_schedule($1, $2, $3)", [parsed.data.id, start, end]));
    return "Booking time saved.";
  });
}

export async function assignCleaner(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = z.object({ id: uuid, staff: uuid, key: uuid }).safeParse({ id: form.get("id"), staff: form.get("staff"), key: form.get("key") });
  if (!parsed.success) return state(false, "Choose an available team member.");
  return run(parsed.data.id, async (actor) => {
    await withTx(actor, async (tx) => {
      const { rows } = await tx.query<{ scheduled_start_at: Date | null; scheduled_end_at: Date | null }>(
        "select scheduled_start_at, scheduled_end_at from ops.bookings where id = $1", [parsed.data.id],
      );
      if (!rows[0]?.scheduled_start_at || !rows[0]?.scheduled_end_at) throw new DomainError("VALIDATION_FAILED", "Set a time first.");
      await tx.query("select ops.fn_assign_staff($1, $2, $3, $4, $5)",
        [parsed.data.id, parsed.data.staff, rows[0].scheduled_start_at, rows[0].scheduled_end_at, parsed.data.key]);
    });
    return "Team member assigned.";
  });
}

export async function removeCleaner(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = z.object({ id: uuid, assignment: uuid }).safeParse({ id: form.get("id"), assignment: form.get("assignment") });
  if (!parsed.success) return state(false, "Choose a team member to remove.");
  return run(parsed.data.id, async (actor) => {
    await unassignCleaner(actor, parsed.data.id, parsed.data.assignment);
    return "Team member removed.";
  });
}

export async function startJob(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = uuid.safeParse(form.get("id"));
  if (!parsed.success) return state(false, "Job not found.");
  return run(parsed.data, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_start_job($1)", [parsed.data]));
    return "Job started.";
  });
}

export async function completeJob(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = z.object({ id: uuid, waive: z.boolean(), reason: z.string().max(500).optional() }).safeParse({
    id: form.get("id"), waive: form.get("waive") === "true",
    reason: form.get("reason") || undefined,
  });
  if (!parsed.success) return state(false, "Check the completion details.");
  return run(parsed.data.id, async (actor) => {
    const allowed = await withTx(actor, async (tx) => {
      const { rows } = await tx.query<{ allowed: boolean }>(
        `select core.auth_has_permission('booking.write', b.business_unit_id) or exists
          (select 1 from ops.booking_assignments a where a.booking_id = b.id and a.staff_id = $2 and a.cancelled_at is null) as allowed
         from ops.bookings b where b.id = $1`, [parsed.data.id, actor.userId],
      );
      return rows[0]?.allowed ?? false;
    });
    if (!allowed) throw new DomainError("FORBIDDEN", "This job is not assigned to you.");
    let storage: ReturnType<typeof getJobPhotoStorage> | null = null;
    let photoKey: string | null = null;
    let contentType: string | null = null;
    if (!parsed.data.waive) {
      const photo = form.get("photo");
      if (!(photo instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(photo.type) || photo.size < 1 || photo.size > 5_000_000)
        throw new DomainError("VALIDATION_FAILED", "Choose a JPG, PNG or WEBP photo under 5 MB.");
      contentType = photo.type;
      photoKey = `${parsed.data.id}/${randomUUID()}`;
      storage = getJobPhotoStorage();
      await storage.upload(photoKey, new Uint8Array(await photo.arrayBuffer()), contentType);
    }
    try {
      await withTx({ kind: "service" }, async (tx) => {
        if (photoKey && contentType) await tx.query("select ops.fn_record_job_photo($1, $2, $3)", [parsed.data.id, photoKey, contentType]);
        await tx.query("select ops.fn_complete_job($1, $2, $3, $4)", [parsed.data.id, photoKey, parsed.data.waive, parsed.data.reason ?? null]);
      });
    } catch (error) { if (photoKey && storage) await storage.remove(photoKey); throw error; }
    return "Job completed.";
  });
}

export async function decideChange(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = z.object({ id: uuid, requestId: uuid, approve: z.enum(["true","false"]), reason: z.string().max(500) }).safeParse({
    id: form.get("id"), requestId: form.get("requestId"), approve: form.get("approve"), reason: form.get("reason") ?? "",
  });
  if (!parsed.success) return state(false, "Choose a request and decision.");
  return run(parsed.data.id, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_decide_booking_change($1, $2, $3)",
      [parsed.data.requestId, parsed.data.approve === "true", parsed.data.reason]));
    return parsed.data.approve === "true" ? "Change approved." : "Change denied.";
  });
}

export async function resolveDispute(_: BookingActionState, form: FormData): Promise<BookingActionState> {
  const parsed = z.object({ id: uuid, to: z.enum(["completed","cancelled"]), note: z.string().trim().min(5).max(500) }).safeParse({
    id: form.get("id"), to: form.get("to"), note: form.get("note"),
  });
  if (!parsed.success) return state(false, "Add a resolution note and choose an outcome.");
  return run(parsed.data.id, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_resolve_dispute($1, $2::ops.booking_status, $3)",
      [parsed.data.id, parsed.data.to, parsed.data.note]));
    return "Dispute resolved.";
  });
}
