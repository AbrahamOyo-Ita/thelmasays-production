"use server";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/domain/ops/quote-money";

export type SessionState = { ok: boolean; message: string } | null;
const result = (ok: boolean, message: string): SessionState => ({ ok, message });
export async function saveCoachingSession(_: SessionState, form: FormData): Promise<SessionState> {
  const parsed = z.object({ key: z.string().regex(/^[a-z0-9_-]{2,80}$/), name: z.string().trim().min(2).max(120),
    description: z.string().max(2000), duration: z.coerce.number().int().min(15).max(480),
    mode: z.enum(["virtual", "in_person"]), fee: z.string(), notice: z.coerce.number().int().min(0).max(43200),
    before: z.coerce.number().int().min(0).max(1440), after: z.coerce.number().int().min(0).max(1440),
    hold: z.coerce.number().int().min(1).max(60), prep: z.string().max(3000), policy: z.string().max(3000),
    cutoff: z.coerce.number().int().min(0).max(720) }).safeParse({
      key: form.get("key"), name: form.get("name"), description: form.get("description"),
      duration: form.get("duration"), mode: form.get("mode"), fee: form.get("fee"),
      notice: form.get("notice"), before: form.get("before"), after: form.get("after"),
      hold: form.get("hold"), prep: form.get("prep"), policy: form.get("policy"), cutoff: form.get("cutoff") });
  if (!parsed.success || parsed.data.duration % 15 !== 0) return result(false, "Check the session settings.");
  let feeKobo: string | null = null;
  try { if (parsed.data.fee.trim()) feeKobo = parseNairaInput(parsed.data.fee).toString(); }
  catch { return result(false, "Enter a valid naira fee."); }
  const feeApproved = form.get("feeApproved") === "on";
  if (feeApproved && feeKobo === null) return result(false, "Set a fee before approving it.");
  const session = await getStaffSession();
  if (session.mode !== "live") return result(false, "Sign in to save session settings.");
  const d = parsed.data;
  try {
    await withTx(session.actor, (tx) => tx.query("select ops.fn_save_coaching_session_type($1::jsonb)", [JSON.stringify({
      key: d.key, name: d.name, description: d.description, duration_minutes: d.duration, mode: d.mode,
      fee_kobo: feeKobo, fee_approved: feeApproved, minimum_notice_minutes: d.notice,
      buffer_before_minutes: d.before, buffer_after_minutes: d.after, hold_minutes: d.hold,
      prep_notes: d.prep, cancellation_policy: d.policy, reschedule_cutoff_hours: d.cutoff,
      enquiry_only: form.get("enquiryOnly") === "on", active: form.get("active") === "on",
    })]));
    revalidatePath("/admin/operations/coaching");
    return result(true, "Session saved.");
  } catch (error) { return result(false, fromDatabaseError(error).message); }
}
