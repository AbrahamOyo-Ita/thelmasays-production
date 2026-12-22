"use client";
import { useActionState } from "react";
import { saveCoachingSession } from "@/app/admin/(app)/operations/coaching/actions";

export type SessionDefaults = { key: string; name: string; description: string; duration_minutes: number;
  mode: string; fee_kobo: string | null; fee_approved: boolean; minimum_notice_minutes: number;
  buffer_before_minutes: number; buffer_after_minutes: number; hold_minutes: number; prep_notes: string;
  cancellation_policy: string; reschedule_cutoff_hours: number; enquiry_only: boolean; active: boolean };
const input = "mt-1 min-h-11 w-full rounded-card border border-grey-300 bg-white px-3 text-small";
function feeInput(kobo: string | null | undefined): string {
  if (!kobo) return "";
  const amount = BigInt(kobo);
  const naira = amount / 100n;
  const cents = amount % 100n;
  return cents === 0n ? naira.toString() : `${naira}.${cents.toString().padStart(2,"0")}`;
}
export function CoachingSessionForm({ defaults }: { defaults?: SessionDefaults }) {
  const [state, action, pending] = useActionState(saveCoachingSession, null);
  const d = defaults;
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
    <label className="text-small">Key<input name="key" required pattern="[a-z0-9_-]+" defaultValue={d?.key} readOnly={Boolean(d)} className={input} /></label>
    <label className="text-small">Name<input name="name" required defaultValue={d?.name} className={input} /></label>
    <label className="text-small sm:col-span-2">Description<textarea name="description" defaultValue={d?.description} maxLength={2000} className={input} /></label>
    <label className="text-small">Duration, minutes<input name="duration" type="number" min="15" max="480" step="15" required defaultValue={d?.duration_minutes ?? 60} className={input} /></label>
    <label className="text-small">Mode<select name="mode" defaultValue={d?.mode ?? "virtual"} className={input}><option value="virtual">Virtual</option><option value="in_person">In person</option></select></label>
    <label className="text-small">Fee, ₦<input name="fee" inputMode="decimal" defaultValue={feeInput(d?.fee_kobo)} className={input} /></label>
    <label className="flex items-center gap-2 text-small"><input type="checkbox" name="feeApproved" defaultChecked={d?.fee_approved} /> Fee approved by Thelma</label>
    <label className="text-small">Minimum notice, minutes<input name="notice" type="number" min="0" max="43200" required defaultValue={d?.minimum_notice_minutes ?? 1440} className={input} /></label>
    <label className="text-small">Hold, minutes<input name="hold" type="number" min="1" max="60" required defaultValue={d?.hold_minutes ?? 15} className={input} /></label>
    <label className="text-small">Buffer before, minutes<input name="before" type="number" min="0" max="1440" required defaultValue={d?.buffer_before_minutes ?? 0} className={input} /></label>
    <label className="text-small">Buffer after, minutes<input name="after" type="number" min="0" max="1440" required defaultValue={d?.buffer_after_minutes ?? 0} className={input} /></label>
    <label className="text-small sm:col-span-2">Preparation notes<textarea name="prep" defaultValue={d?.prep_notes} maxLength={3000} className={input} /></label>
    <label className="text-small sm:col-span-2">Cancellation policy<textarea name="policy" defaultValue={d?.cancellation_policy} maxLength={3000} className={input} /></label>
    <label className="text-small">Reschedule cutoff, hours<input name="cutoff" type="number" min="0" max="720" required defaultValue={d?.reschedule_cutoff_hours ?? 24} className={input} /></label>
    <label className="flex items-center gap-2 text-small"><input type="checkbox" name="enquiryOnly" defaultChecked={d?.enquiry_only} /> Enquiry only</label>
    <label className="flex items-center gap-2 text-small"><input type="checkbox" name="active" defaultChecked={d?.active ?? true} /> Active</label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white sm:col-span-2">{pending ? "Saving…" : "Save session"}</button>
    {state && <p role="status" className={`text-small sm:col-span-2 ${state.ok ? "text-success-700" : "text-danger-700"}`}>{state.message}</p>}
  </form>;
}
