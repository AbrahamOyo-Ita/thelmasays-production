"use client";
import { useActionState } from "react";
import { publishEngagement, saveEngagementDelivery, saveEngagementPortfolio, uploadEngagementRunSheet } from
  "@/app/admin/(app)/operations/engagements/[id]/actions";

const input = "mt-1 min-h-11 w-full rounded-card border border-grey-300 bg-white px-3 text-small";
type Delivery = { id: string; contact_name: string | null; contact_phone: string | null; dress_code: string | null;
  arrival_at: Date | null; portfolio_title: string | null; portfolio_summary: string | null;
  consent_source: string | null; published_at: Date | null; status: string };
const localInput = (date: Date | null) => date ? new Date(new Date(date).getTime()+3_600_000).toISOString().slice(0,16) : "";
export function DeliveryForm({ value }: { value: Delivery }) {
  const [state, action, pending] = useActionState(saveEngagementDelivery,null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={value.id} />
    <label className="text-small">Contact on the day<input name="contact" required defaultValue={value.contact_name ?? ""} className={input} /></label>
    <label className="text-small">Contact phone<input name="phone" type="tel" required defaultValue={value.contact_phone ?? ""} className={input} /></label>
    <label className="text-small">Dress code<input name="dress" defaultValue={value.dress_code ?? ""} className={input} /></label>
    <label className="text-small">Arrival · Lagos<input name="arrival" type="datetime-local" required defaultValue={localInput(value.arrival_at)} className={input} /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white sm:col-span-2">{pending ? "Saving…" : "Save delivery details"}</button>
    {state && <p role="status" className={`text-small sm:col-span-2 ${state.ok ? "text-success-700" : "text-danger-700"}`}>{state.message}</p>}
  </form>;
}
export function RunSheetForm({ id, requestKey }: { id: string; requestKey: string }) {
  const [state, action, pending] = useActionState(uploadEngagementRunSheet,null);
  return <form action={action} className="mt-4 grid gap-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={requestKey} />
    <label className="text-small">Run sheet PDF or image<input name="file" type="file" required accept=".pdf,.jpg,.jpeg,.png,.webp"
      className={`${input} file:rounded-card file:border-0 file:bg-burgundy-700 file:px-4 file:py-2 file:font-semibold file:text-white`} /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white">{pending ? "Uploading…" : "Upload run sheet"}</button>
    {state && <p role="status" className={state.ok ? "text-success-700" : "text-danger-700"}>{state.message}</p>}
  </form>;
}
export function EngagementPortfolioForm({ value }: { value: Delivery }) {
  const [state, action, pending] = useActionState(saveEngagementPortfolio,null);
  const [publishState, publishAction, publishing] = useActionState(publishEngagement,null);
  return <div className="mt-4"><form action={action} className="grid gap-3"><input type="hidden" name="id" value={value.id} />
    <label className="text-small">Approved title<input name="title" required defaultValue={value.portfolio_title ?? ""} className={input} /></label>
    <label className="text-small">Approved summary<textarea name="summary" required defaultValue={value.portfolio_summary ?? ""} className={input} /></label>
    <label className="text-small">Where organiser consent was recorded<input name="consent" required defaultValue={value.consent_source ?? ""} className={input} /></label>
    <button disabled={pending} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white">{pending ? "Saving…" : "Save copy and consent"}</button>
    {state && <p role="status" className={state.ok ? "text-success-700" : "text-danger-700"}>{state.message}</p>}
  </form><form action={publishAction} className="mt-4"><input type="hidden" name="id" value={value.id} />
    <button disabled={publishing || value.status !== "completed" || !value.consent_source} className="min-h-11 rounded-pill border border-burgundy-700 px-5 text-small font-semibold text-burgundy-700 disabled:opacity-50">{publishing ? "Publishing…" : "Publish portfolio item"}</button>
    {publishState && <p role="status" className={publishState.ok ? "text-success-700" : "text-danger-700"}>{publishState.message}</p>}
  </form>{value.published_at && <p className="mt-2 text-small text-success-700">Published</p>}</div>;
}
