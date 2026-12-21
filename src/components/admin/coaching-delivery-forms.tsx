"use client";
import { useActionState } from "react";
import { finishCoaching, saveMeetingLink } from "@/app/admin/(app)/operations/coaching/[id]/actions";

export function MeetingLinkForm({ id, link }: { id: string; link: string | null }) {
  const [state, action, pending] = useActionState(saveMeetingLink, null);
  return <form action={action} className="mt-4 grid gap-3"><input type="hidden" name="id" value={id} />
    <label className="text-small">Secure meeting URL<input name="link" type="url" required defaultValue={link ?? ""}
      className="mt-1 min-h-11 w-full rounded-card border border-grey-300 bg-white px-3" /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white">{pending ? "Saving…" : "Save meeting link"}</button>
    {state && <p role="status" className={state.ok ? "text-success-700" : "text-danger-700"}>{state.message}</p>}
  </form>;
}
export function CoachingOutcomeForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(finishCoaching, null);
  return <form action={action} className="mt-4 flex flex-wrap items-end gap-3"><input type="hidden" name="id" value={id} />
    <label className="text-small">Outcome<select name="outcome" className="mt-1 min-h-11 rounded-card border border-grey-300 bg-white px-3"><option value="completed">Completed</option><option value="no_show">No-show</option></select></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white">{pending ? "Saving…" : "Record outcome"}</button>
    {state && <p role="status" className={state.ok ? "text-success-700" : "text-danger-700"}>{state.message}</p>}
  </form>;
}
