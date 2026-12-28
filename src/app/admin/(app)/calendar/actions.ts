"use server";
import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";

export type CalendarState = { ok: boolean; message: string } | null;
const result = (ok: boolean, message: string): CalendarState => ({ ok, message });
async function save(sql: string, values: unknown[]): Promise<CalendarState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return result(false, "Sign in to manage the calendar.");
  try {
    await withTx(session.actor, (tx) => tx.query(sql, values));
    revalidatePath("/admin/calendar");
    return result(true, "Saved.");
  } catch (error) { return result(false, fromDatabaseError(error).message); }
}
const localDateTime = z.iso.datetime({ local: true });
export async function blockCalendar(_: CalendarState, form: FormData): Promise<CalendarState> {
  const parsed = z.object({ kind: z.enum(["travel", "personal"]), start: localDateTime, end: localDateTime,
    reason: z.string().trim().min(3).max(200), key: z.uuid() }).safeParse({
      kind: form.get("kind"), start: form.get("start"), end: form.get("end"),
      reason: form.get("reason"), key: form.get("key") });
  if (!parsed.success) return result(false, "Choose times and add a reason.");
  const { kind, start, end, reason, key } = parsed.data;
  return save("select ops.fn_block_calendar($1,($2::timestamp at time zone 'Africa/Lagos'),($3::timestamp at time zone 'Africa/Lagos'),$4,$5)",
    [kind, start, end, reason, key]);
}
export async function saveWeeklyWindow(_: CalendarState, form: FormData): Promise<CalendarState> {
  const parsed = z.object({ weekday: z.coerce.number().int().min(0).max(6), start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/) }).safeParse({ weekday: form.get("weekday"),
      start: form.get("start"), end: form.get("end") });
  if (!parsed.success) return result(false, "Choose a weekday and hours.");
  return save("select ops.fn_set_availability_rule($1,$2::time,$3::time,true)",
    [parsed.data.weekday, parsed.data.start, parsed.data.end]);
}
export async function toggleWeeklyWindow(form: FormData): Promise<void> {
  const id = z.uuid().safeParse(form.get("id"));
  const active = form.get("active") === "true";
  if (!id.success) return;
  const session = await getStaffSession();
  if (session.mode !== "live") return;
  await withTx(session.actor, (tx) => tx.query("select ops.fn_toggle_availability_rule($1,$2)", [id.data, active]));
  revalidatePath("/admin/calendar");
}
export async function saveDateException(_: CalendarState, form: FormData): Promise<CalendarState> {
  const parsed = z.object({ day: z.iso.date(), closed: z.enum(["true", "false"]),
    start: z.string().optional(), end: z.string().optional(), reason: z.string().trim().max(200).optional() })
    .safeParse({ day: form.get("day"), closed: form.get("closed"), start: form.get("start"),
      end: form.get("end"), reason: form.get("reason") });
  if (!parsed.success) return result(false, "Choose a date and hours.");
  return save("select ops.fn_set_availability_exception($1::date,$2,$3::time,$4::time,$5)",
    [parsed.data.day, parsed.data.closed === "true", parsed.data.start || null,
      parsed.data.end || null, parsed.data.reason ?? null]);
}
export async function releaseBlock(id: string): Promise<void> {
  const session = await getStaffSession();
  if (session.mode !== "live" || !z.uuid().safeParse(id).success) return;
  await withTx(session.actor, (tx) => tx.query("select ops.fn_reservation_transition($1,'released','Block removed')", [id]));
  revalidatePath("/admin/calendar");
}
export type FeedState = { ok: boolean; message: string; path?: string } | null;
export async function rotateCalendarFeed(): Promise<FeedState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return { ok: false, message: "Sign in to rotate the feed." };
  const token = randomUUID();
  const hash = createHash("sha256").update(token).digest();
  try {
    await withTx(session.actor, (tx) => tx.query("select ops.fn_rotate_calendar_feed($1)", [hash]));
    return { ok: true, message: "New feed URL created. Copy it now; the old URL is revoked.", path: `/api/calendar/${token}` };
  } catch (error) { return { ok: false, message: fromDatabaseError(error).message }; }
}
