"use client";
import { useActionState } from "react";
import { blockCalendar, saveDateException, saveWeeklyWindow } from "@/app/admin/(app)/calendar/actions";

const input = "mt-1 min-h-11 w-full rounded-card border border-grey-300 bg-white px-3 text-small";
function Feedback({ state }: { state: { ok: boolean; message: string } | null }) {
  return state && <p role="status" className={`mt-3 text-small ${state.ok ? "text-success-700" : "text-danger-700"}`}>{state.message}</p>;
}
export function BlockForm({ requestKey }: { requestKey: string }) {
  const [state, action, pending] = useActionState(blockCalendar, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="key" value={requestKey} />
    <label className="text-small">Type<select name="kind" className={input}><option value="personal">Personal</option><option value="travel">Travel</option></select></label>
    <label className="text-small">Reason<input name="reason" required maxLength={200} className={input} /></label>
    <label className="text-small">Start · Lagos<input name="start" type="datetime-local" required className={input} /></label>
    <label className="text-small">End · Lagos<input name="end" type="datetime-local" required className={input} /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white sm:col-span-2">{pending ? "Saving…" : "Block time"}</button>
    <div className="sm:col-span-2"><Feedback state={state} /></div>
  </form>;
}
export function WeeklyWindowForm() {
  const [state, action, pending] = useActionState(saveWeeklyWindow, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-3">
    <label className="text-small">Weekday<select name="weekday" className={input}>{["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((day,i)=><option value={i} key={day}>{day}</option>)}</select></label>
    <label className="text-small">From · Lagos<input type="time" name="start" required className={input} /></label>
    <label className="text-small">Until · Lagos<input type="time" name="end" required className={input} /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white sm:col-span-3">{pending ? "Saving…" : "Add weekly window"}</button>
    <div className="sm:col-span-3"><Feedback state={state} /></div>
  </form>;
}
export function DateExceptionForm() {
  const [state, action, pending] = useActionState(saveDateException, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
    <label className="text-small">Date · Lagos<input name="day" type="date" required className={input} /></label>
    <label className="text-small">Availability<select name="closed" className={input}><option value="true">Closed</option><option value="false">Custom hours</option></select></label>
    <label className="text-small">From, if custom<input name="start" type="time" className={input} /></label>
    <label className="text-small">Until, if custom<input name="end" type="time" className={input} /></label>
    <label className="text-small sm:col-span-2">Reason<input name="reason" maxLength={200} className={input} /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white sm:col-span-2">{pending ? "Saving…" : "Save date exception"}</button>
    <div className="sm:col-span-2"><Feedback state={state} /></div>
  </form>;
}
