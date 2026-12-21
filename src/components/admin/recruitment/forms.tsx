"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  employerStatusAction, interviewAction, moveAction, outcomeAction, placementAction, saveVacancyAction, shareAction, vacancyStatusAction, type RecState,
} from "@/app/admin/(app)/recruitment/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PIPELINE, REJECTION_REASONS, STAGE_LABEL, type ApplicationStage, type VacancyStatus } from "@/domain/rec/labels";
import { slugify } from "@/lib/article-body";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/time";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});
function Result({ state }: { state: RecState }) {
  if (!state) return null;
  return <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>;
}

export type VacancyValues = {
  id: string; employerId: string; title: string; slug: string; location: string; workMode: string; employmentType: string; salaryMin: string; salaryMax: string;
  salaryPeriod: string; summary: string; description: string; closesAt: string; showEmployer: boolean; allowReapply: boolean;
};

export function VacancyForm({ employers, initial, disabled }: { employers: { id: string; name: string }[]; initial?: VacancyValues; disabled?: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<RecState, FormData>(saveVacancyAction, null);
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [touched, setTouched] = useState(Boolean(initial));
  const f = state?.fields ?? {};
  const v = initial;
  useEffect(() => {
    if (state?.ok && !v && state.id) router.push(`/admin/recruitment/vacancies/${state.id}`);
  }, [state, v, router]);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={v?.id ?? ""} />
      <fieldset disabled={disabled} className="flex flex-col gap-4">
        <Field id="v-title" label="Role" error={f.title}>
          <Input id="v-title" name="title" defaultValue={v?.title} maxLength={120} placeholder="Store manager" {...err("v-title", f.title)}
            onChange={(e) => { if (!touched) setSlug(slugify(e.target.value)); }} />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="v-slug" label="Web address" hint={`/jobs/${slug || "..."}`} error={f.slug}>
            <Input id="v-slug" name="slug" value={slug} maxLength={90} onChange={(e) => { setTouched(true); setSlug(e.target.value.toLowerCase()); }} {...err("v-slug", f.slug)} />
          </Field>
          <Field id="v-employer" label="Employer" optional hint="Leave empty for our own roles.">
            <Select id="v-employer" name="employerId" defaultValue={v?.employerId ?? ""}>
              <option value="">None</option>
              {employers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
          <Field id="v-location" label="Location" error={f.location}>
            <Input id="v-location" name="location" defaultValue={v?.location ?? "Calabar"} maxLength={120} {...err("v-location", f.location)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="v-mode" label="Work">
              <Select id="v-mode" name="workMode" defaultValue={v?.workMode ?? "on_site"}>
                <option value="on_site">On site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
              </Select>
            </Field>
            <Field id="v-type" label="Type">
              <Select id="v-type" name="employmentType" defaultValue={v?.employmentType ?? "full_time"}>
                <option value="full_time">Full time</option><option value="part_time">Part time</option><option value="contract">Contract</option>
                <option value="temporary">Temporary</option><option value="internship">Internship</option>
              </Select>
            </Field>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field id="v-min" label="Pay from (₦)" optional error={f.salaryMin}>
            <Input id="v-min" name="salaryMin" inputMode="numeric" defaultValue={v?.salaryMin} {...err("v-min", f.salaryMin)} />
          </Field>
          <Field id="v-max" label="Pay to (₦)" optional error={f.salaryMax}>
            <Input id="v-max" name="salaryMax" inputMode="numeric" defaultValue={v?.salaryMax} {...err("v-max", f.salaryMax)} />
          </Field>
          <Field id="v-per" label="Per">
            <Select id="v-per" name="salaryPeriod" defaultValue={v?.salaryPeriod ?? "month"}><option value="month">Month</option><option value="year">Year</option></Select>
          </Field>
        </div>
        <Field id="v-summary" label="Summary" hint="One or two sentences for the jobs list." error={f.summary}>
          <Textarea id="v-summary" name="summary" rows={2} maxLength={300} defaultValue={v?.summary} {...err("v-summary", f.summary)} />
        </Field>
        <Field id="v-desc" label="Description" hint="## for headings, - for bullets. What they will do, what they bring, how to succeed." error={f.description}>
          <Textarea id="v-desc" name="description" rows={10} maxLength={20000} defaultValue={v?.description} className="font-mono text-[0.9375rem]" />
        </Field>
        <Field id="v-closes" label="Closing date" optional hint="Applications stop at the end of this day.">
          <Input id="v-closes" name="closesAt" type="date" defaultValue={v?.closesAt} />
        </Field>
        <label className="flex items-center gap-3 text-small"><input type="checkbox" name="showEmployer" defaultChecked={v?.showEmployer} className="size-5 accent-burgundy-700" /> Show the employer&apos;s name on the job page</label>
        <label className="flex items-center gap-3 text-small"><input type="checkbox" name="allowReapply" defaultChecked={v?.allowReapply} className="size-5 accent-burgundy-700" /> Let people apply again after withdrawing</label>
      </fieldset>
      {!disabled && <Button type="submit" loading={pending} loadingLabel="Saving" className="self-start">{v ? "Save changes" : "Create draft"}</Button>}
      <Result state={state} />
    </form>
  );
}

const MOVES: Record<VacancyStatus, { to: VacancyStatus; label: string; variant: "primary" | "secondary" | "destructive"; publish: boolean }[]> = {
  draft: [{ to: "under_review", label: "Send for review", variant: "secondary", publish: false }, { to: "published", label: "Publish", variant: "primary", publish: true }],
  under_review: [{ to: "published", label: "Approve and publish", variant: "primary", publish: true }, { to: "draft", label: "Back to draft", variant: "secondary", publish: false }],
  published: [{ to: "closed", label: "Close applications", variant: "secondary", publish: true }, { to: "filled", label: "Mark filled", variant: "secondary", publish: true }],
  closed: [{ to: "published", label: "Reopen", variant: "secondary", publish: true }, { to: "filled", label: "Mark filled", variant: "secondary", publish: true }, { to: "archived", label: "Archive", variant: "destructive", publish: true }],
  filled: [{ to: "archived", label: "Archive", variant: "secondary", publish: true }],
  archived: [],
};

export function VacancyStatusButtons({ id, status, canPublish }: { id: string; status: VacancyStatus; canPublish: boolean }) {
  const [state, action, pending] = useActionState<RecState, FormData>(vacancyStatusAction, null);
  const moves = MOVES[status].filter((m) => !m.publish || canPublish);
  if (!moves.length) return null;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {moves.map((m) => <Button key={m.to} type="submit" name="to" value={m.to} variant={m.variant} loading={pending} loadingLabel="Working">{m.label}</Button>)}
      </div>
      <Result state={state} />
    </form>
  );
}

export type Card = {
  id: string; reference: string; name: string; email: string; phone: string | null; location: string; stage: ApplicationStage; coverNote: string; createdAt: string;
  rejectionReason: string | null; interview: { id: string; startsAt: string; mode: string; location: string; outcome: string } | null;
  share: { id: string; scope: string; expiresAt: string } | null; placement: { startDate: string; feeBasis: string } | null;
};

/** REC-203, REC-205: the board. Every move is a form, so it works by keyboard and on a phone; bulk move for several at once. */
export function PipelineBoard({ vacancyId, cards, canShare, hasEmployer }: { vacancyId: string; cards: Card[]; canShare: boolean; hasEmployer: boolean }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [bulk, bulkAction, bulkPending] = useActionState<RecState, FormData>(moveAction, null);
  const [bulkTo, setBulkTo] = useState("screening");
  const columns: { key: string; label: string; items: Card[] }[] = [
    ...PIPELINE.map((s) => ({ key: s, label: STAGE_LABEL[s], items: cards.filter((c) => c.stage === s) })),
    { key: "closed", label: "Closed", items: cards.filter((c) => c.stage === "rejected" || c.stage === "withdrawn") },
  ];
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const active = cards.find((c) => c.id === open) ?? null;

  return (
    <div>
      {selected.length > 0 && (
        <form action={bulkAction} className="mb-4 flex flex-wrap items-end gap-3 rounded-card bg-pink-50 p-3">
          <input type="hidden" name="vacancyId" value={vacancyId} />
          <input type="hidden" name="ids" value={selected.join(",")} />
          <p className="self-center text-small font-semibold">{selected.length} selected</p>
          <Field id="bulk-to" label="Move to">
            <Select id="bulk-to" name="to" value={bulkTo} onChange={(e) => setBulkTo(e.target.value)}>
              {["screening", "shortlisted", "interview", "offer", "rejected"].map((s) => <option key={s} value={s}>{STAGE_LABEL[s as ApplicationStage]}</option>)}
            </Select>
          </Field>
          {bulkTo === "rejected" && (
            <Field id="bulk-reason" label="Reason">
              <Select id="bulk-reason" name="reason" defaultValue="">{[["", "Choose"], ...Object.entries(REJECTION_REASONS)].map(([k, l]) => <option key={k} value={k} disabled={!k}>{l}</option>)}</Select>
            </Field>
          )}
          <Button type="submit" loading={bulkPending} loadingLabel="Moving" onClick={() => setTimeout(() => setSelected([]), 0)}>Move</Button>
          <button type="button" className="min-h-11 px-2 text-small font-semibold underline" onClick={() => setSelected([])}>Clear</button>
          {bulk && <div className="w-full"><Result state={bulk} /></div>}
        </form>
      )}
      <div className="flex snap-x gap-3 overflow-x-auto pb-3">
        {columns.map((col) => (
          <section key={col.key} aria-label={`${col.label}, ${col.items.length}`} className="w-64 shrink-0 snap-start rounded-card bg-grey-100 p-2">
            <h3 className="flex items-center justify-between px-2 py-1.5 text-small font-semibold">{col.label}<span className="tabular rounded-pill bg-white px-2 text-micro">{col.items.length}</span></h3>
            <ul className="flex flex-col gap-2">
              {col.items.map((c) => (
                <li key={c.id} className={cn("rounded-tile bg-white p-3 shadow-sm ring-1 ring-transparent", open === c.id && "ring-burgundy-700")}>
                  <div className="flex items-start gap-2">
                    {col.key !== "closed" && col.key !== "placed" && (
                      <input type="checkbox" aria-label={`Select ${c.name}`} checked={selected.includes(c.id)} onChange={() => toggle(c.id)} className="mt-1 size-4 accent-burgundy-700" />
                    )}
                    <button type="button" onClick={() => setOpen(open === c.id ? null : c.id)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate font-semibold">{c.name}</span>
                      <span className="block truncate text-micro text-grey-500">{c.reference} · {formatDate(new Date(c.createdAt))}</span>
                      {c.interview?.outcome === "scheduled" && <span className="mt-1 block text-micro text-info-700">Interview {formatDate(new Date(c.interview.startsAt))}</span>}
                      {c.share && <span className="mt-1 block text-micro text-success-700">Shared with employer</span>}
                      {c.stage === "rejected" && c.rejectionReason && <span className="mt-1 block text-micro text-grey-500">{REJECTION_REASONS[c.rejectionReason]}</span>}
                      {c.stage === "withdrawn" && <span className="mt-1 block text-micro text-grey-500">Withdrawn by candidate</span>}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {active && <CardDetail key={active.id} card={active} vacancyId={vacancyId} canShare={canShare} hasEmployer={hasEmployer} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CardDetail({ card: c, vacancyId, canShare, hasEmployer, onClose }: { card: Card; vacancyId: string; canShare: boolean; hasEmployer: boolean; onClose: () => void }) {
  const [move, moveFormAction, movePending] = useActionState<RecState, FormData>(moveAction, null);
  const [iv, ivAction, ivPending] = useActionState<RecState, FormData>(interviewAction, null);
  const [oc, ocAction, ocPending] = useActionState<RecState, FormData>(outcomeAction, null);
  const [pl, plAction, plPending] = useActionState<RecState, FormData>(placementAction, null);
  const [sh, shAction, shPending] = useActionState<RecState, FormData>(shareAction, null);
  const [to, setTo] = useState<string>("");
  const closed = ["placed", "rejected", "withdrawn"].includes(c.stage);
  const hidden = <><input type="hidden" name="vacancyId" value={vacancyId} /><input type="hidden" name="applicationId" value={c.id} /></>;
  return (
    <section aria-labelledby="card-title" className="mt-4 rounded-panel bg-white p-5 shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="card-title" className="font-display text-[1.5rem]">{c.name}</h3>
          <p className="text-small text-grey-500">{c.reference} · {STAGE_LABEL[c.stage]}{c.location ? ` · ${c.location}` : ""}</p>
          <p className="mt-1 text-small"><a href={`mailto:${c.email}`} className="font-semibold text-burgundy-700 underline underline-offset-4">{c.email}</a>{c.phone && <> · <a href={`tel:${c.phone}`} className="font-semibold text-burgundy-700 underline underline-offset-4">{c.phone}</a></>}</p>
        </div>
        <div className="flex gap-2">
          <a href={`/admin/recruitment/applications/${c.id}/cv`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-input bg-grey-100 px-4 text-small font-semibold hover:bg-grey-200">Open CV</a>
          <button type="button" onClick={onClose} className="min-h-11 px-3 text-small font-semibold underline">Close</button>
        </div>
      </div>
      {c.coverNote && <p className="mt-4 whitespace-pre-line rounded-card bg-porcelain p-4 text-small text-grey-700">{c.coverNote}</p>}

      {!closed && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <form action={moveFormAction} className="flex flex-col gap-3 rounded-card border border-grey-200 p-4">
            <input type="hidden" name="vacancyId" value={vacancyId} /><input type="hidden" name="ids" value={c.id} />
            <h4 className="font-semibold">Move</h4>
            <Field id="m-to" label="Stage">
              <Select id="m-to" name="to" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="" disabled>Choose</option>
                {(["submitted", "screening", "shortlisted", "interview", "offer", "rejected"] as ApplicationStage[]).filter((s) => s !== c.stage).map((s) => <option key={s} value={s}>{s === "rejected" ? "Not taken forward" : STAGE_LABEL[s]}</option>)}
              </Select>
            </Field>
            {to === "rejected" && (
              <>
                <Field id="m-reason" label="Reason"><Select id="m-reason" name="reason" defaultValue="">{[["", "Choose"], ...Object.entries(REJECTION_REASONS)].map(([k, l]) => <option key={k} value={k} disabled={!k}>{l}</option>)}</Select></Field>
                <Field id="m-note" label="Note" optional hint="Internal. The candidate never sees it."><Input id="m-note" name="note" maxLength={1000} /></Field>
              </>
            )}
            <Button type="submit" variant={to === "rejected" ? "destructive" : "primary"} loading={movePending} loadingLabel="Moving" disabled={!to} className="self-start">Move</Button>
            <Result state={move} />
          </form>

          <form action={ivAction} className="flex flex-col gap-3 rounded-card border border-grey-200 p-4">
            {hidden}
            <h4 className="font-semibold">Interview</h4>
            {c.interview && <p className="text-small text-grey-700">{formatDate(new Date(c.interview.startsAt))}, {formatTime(new Date(c.interview.startsAt))} · {c.interview.mode.replace("_", " ")} · {c.interview.outcome.replace("_", " ")}</p>}
            <div className="grid grid-cols-2 gap-3">
              <Field id="i-at" label="When"><Input id="i-at" name="startsAt" type="datetime-local" /></Field>
              <Field id="i-mode" label="How"><Select id="i-mode" name="mode" defaultValue="in_person"><option value="in_person">In person</option><option value="phone">Phone</option><option value="video">Video</option></Select></Field>
            </div>
            <Field id="i-loc" label="Where or link" optional><Input id="i-loc" name="location" maxLength={300} /></Field>
            <Field id="i-panel" label="Panel" optional><Input id="i-panel" name="panel" maxLength={300} /></Field>
            <Button type="submit" variant="secondary" loading={ivPending} loadingLabel="Scheduling" className="self-start">Schedule interview</Button>
            <Result state={iv} />
          </form>

          {c.interview?.outcome === "scheduled" && (
            <form action={ocAction} className="flex flex-wrap items-end gap-3 rounded-card border border-grey-200 p-4">
              <input type="hidden" name="vacancyId" value={vacancyId} /><input type="hidden" name="interviewId" value={c.interview.id} />
              <Field id="o-out" label="Interview outcome"><Select id="o-out" name="outcome" defaultValue="passed"><option value="passed">Passed</option><option value="not_passed">Not passed</option><option value="no_show">Did not attend</option><option value="cancelled">Cancelled</option></Select></Field>
              <Button type="submit" variant="secondary" loading={ocPending} loadingLabel="Saving">Save outcome</Button>
              <div className="w-full"><Result state={oc} /></div>
            </form>
          )}

          {canShare && hasEmployer && (
            <form action={shAction} className="flex flex-col gap-3 rounded-card border border-grey-200 p-4">
              {hidden}
              <h4 className="font-semibold">Share with the employer</h4>
              {c.share ? (
                <>
                  <p className="text-small text-grey-700">Shared ({c.share.scope === "both" ? "profile and CV" : c.share.scope}) until {formatDate(new Date(c.share.expiresAt))}.</p>
                  <input type="hidden" name="shareId" value={c.share.id} />
                  <Button type="submit" variant="destructive" loading={shPending} loadingLabel="Ending" className="self-start">End share</Button>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="s-scope" label="What"><Select id="s-scope" name="scope" defaultValue="both"><option value="both">Profile and CV</option><option value="profile">Profile only</option><option value="cv">CV only</option></Select></Field>
                    <Field id="s-days" label="For (days)"><Input id="s-days" name="days" type="number" min={1} max={90} defaultValue={30} /></Field>
                  </div>
                  <Button type="submit" loading={shPending} loadingLabel="Sharing" className="self-start">Share</Button>
                </>
              )}
              <Result state={sh} />
            </form>
          )}

          {c.stage === "offer" && (
            <form action={plAction} className="flex flex-col gap-3 rounded-card border border-grey-200 p-4">
              {hidden}
              <h4 className="font-semibold">Record the placement</h4>
              <Field id="p-start" label="Start date"><Input id="p-start" name="startDate" type="date" /></Field>
              <Field id="p-fee" label="Fee basis"><Input id="p-fee" name="feeBasis" maxLength={300} placeholder="15% of first-year salary" /></Field>
              <Button type="submit" loading={plPending} loadingLabel="Saving" className="self-start">Mark placed</Button>
              <Result state={pl} />
            </form>
          )}
        </div>
      )}
      {c.placement && <p className="mt-4 rounded-card bg-success-50 p-3 text-small text-success-700">Placed. Starts {formatDate(new Date(c.placement.startDate))}. Fee: {c.placement.feeBasis}</p>}
    </section>
  );
}

export function EmployerActions({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState<RecState, FormData>(employerStatusAction, null);
  const [reject, setReject] = useState(false);
  const moves: { to: string; label: string; variant: "primary" | "secondary" | "destructive" }[] =
    status === "pending" || status === "under_review" ? [{ to: "verified", label: "Verify", variant: "primary" }, ...(status === "pending" ? [{ to: "under_review", label: "Checking", variant: "secondary" as const }] : [])]
    : status === "verified" ? [] : status === "suspended" ? [{ to: "verified", label: "Reinstate", variant: "secondary" }] : status === "rejected" ? [{ to: "under_review", label: "Look again", variant: "secondary" }] : [];
  const negative = status === "verified" ? "suspended" : status === "pending" || status === "under_review" ? "rejected" : null;
  return (
    <form action={action} className="flex flex-col items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap justify-end gap-2">
        {moves.map((m) => <Button key={m.to} type="submit" name="to" value={m.to} variant={m.variant} loading={pending} loadingLabel="Working">{m.label}</Button>)}
        {negative && !reject && <Button type="button" variant="ghost" onClick={() => setReject(true)}>{negative === "suspended" ? "Suspend" : "Reject"}</Button>}
      </div>
      {negative && reject && (
        <div className="flex flex-wrap items-end gap-2">
          <Field id={`note-${id}`} label="Reason"><Input id={`note-${id}`} name="note" maxLength={500} /></Field>
          <Button type="submit" name="to" value={negative} variant="destructive" loading={pending} loadingLabel="Working">{negative === "suspended" ? "Suspend" : "Reject"}</Button>
        </div>
      )}
      <Result state={state} />
    </form>
  );
}
