"use client";

import { useActionState, useState } from "react";
import type { TrainingState } from "@/app/admin/(app)/training/actions";
import {
  approveCompletionAction,
  completionRuleAction,
  revokeCertificateAction,
  saveAttendanceAction,
  saveSessionAction,
} from "@/app/admin/(app)/training/completion-actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { Mark } from "@/domain/ops/training-completion";
import { cn } from "@/lib/cn";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

function Result({ state }: { state: TrainingState }) {
  if (!state) return null;
  return (
    <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>
      {state.message}
    </p>
  );
}

export function SessionForm({ cohortId, defaultStart }: { cohortId: string; defaultStart: string }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(saveSessionAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" noValidate>
      <input type="hidden" name="id" value="" />
      <input type="hidden" name="cohortId" value={cohortId} />
      <Field id="session-title" label="Session" error={f.title}>
        <Input id="session-title" name="title" placeholder="Week 1" maxLength={120} required {...err("session-title", f.title)} />
      </Field>
      <Field id="session-start" label="Starts (Lagos time)" error={f.startsAt}>
        <Input id="session-start" name="startsAt" type="datetime-local" defaultValue={defaultStart} required {...err("session-start", f.startsAt)} />
      </Field>
      <Button type="submit" variant="secondary" loading={pending}>Add session</Button>
      <div className="sm:col-span-3"><Result state={state?.fields ? null : state} /></div>
    </form>
  );
}

const MARK_LABEL: Record<Mark, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };
const MARK_ON: Record<Mark, string> = {
  present: "bg-success-700 text-white",
  late: "bg-warning-700 text-white",
  absent: "bg-danger-700 text-white",
  excused: "bg-grey-700 text-white",
};

/** TRN-004: built for a phone at the door. Big targets, one save, "everyone present" as the usual start. */
export function AttendanceSheetForm({ sessionId, cohortId, people }: {
  sessionId: string; cohortId: string; people: { registrationId: string; reference: string; name: string | null; mark: Mark | null }[];
}) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(saveAttendanceAction, null);
  const [marks, setMarks] = useState<Record<string, Mark | null>>(() => Object.fromEntries(people.map((p) => [p.registrationId, p.mark])));
  const done = Object.values(marks).filter(Boolean).length;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="cohortId" value={cohortId} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-small text-grey-700"><span className="tabular font-semibold text-grey-950">{done}</span> of {people.length} marked</p>
        <Button type="button" variant="ghost" onClick={() => setMarks(Object.fromEntries(people.map((p) => [p.registrationId, marks[p.registrationId] ?? "present"])))}>
          Mark the rest present
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {people.map((p) => (
          <li key={p.registrationId}>
            <fieldset className="rounded-card bg-white p-3 shadow-panel">
              <legend className="sr-only">{p.name ?? p.reference}</legend>
              <p aria-hidden="true" className="mb-2 font-semibold">{p.name ?? "Participant"} <span className="tabular text-micro font-normal text-grey-500">{p.reference}</span></p>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(MARK_LABEL) as Mark[]).map((m) => {
                  const on = marks[p.registrationId] === m;
                  return (
                    <label key={m} className={cn(
                      "flex min-h-12 cursor-pointer items-center justify-center rounded-input text-small font-semibold transition-colors duration-[200ms] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-burgundy-700",
                      on ? MARK_ON[m] : "bg-grey-100 text-grey-700 hover:bg-grey-200",
                    )}>
                      <input type="radio" className="sr-only" name={`mark:${p.registrationId}`} value={m} checked={on}
                        onChange={() => setMarks((s) => ({ ...s, [p.registrationId]: m }))} />
                      {MARK_LABEL[m]}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 rounded-panel bg-white/90 p-3 shadow-overlay backdrop-blur lg:bottom-4">
        <Result state={state} />
        <Button type="submit" size="lg" loading={pending} disabled={done === 0}>Save attendance</Button>
      </div>
    </form>
  );
}

export function CompletionRuleForm({ programmeId, cohortId, pct, assessment }: { programmeId: string; cohortId: string; pct: number; assessment: boolean }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(completionRuleAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="programmeId" value={programmeId} />
      <input type="hidden" name="cohortId" value={cohortId} />
      <Field id="rule-pct" label="Minimum attendance (%)" hint="Excused sessions do not count against anyone." error={f.pct}>
        <Input id="rule-pct" name="pct" type="number" inputMode="numeric" min={0} max={100} defaultValue={pct} required className="tabular" {...(f.pct ? err("rule-pct", f.pct) : { "aria-describedby": "rule-pct-hint" })} />
      </Field>
      <label className="flex min-h-11 items-center gap-3 text-small font-semibold">
        <input type="checkbox" name="assessment" defaultChecked={assessment} className="size-5 accent-burgundy-700" />
        An assessment must be passed too
      </label>
      <Result state={state?.fields ? null : state} />
      <div><Button type="submit" variant="secondary" loading={pending}>Save rule</Button></div>
    </form>
  );
}

export function ApproveCompletion({ registrationId, cohortId, eligible, name }: { registrationId: string; cohortId: string; eligible: boolean; name: string }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(approveCompletionAction, null);
  if (state?.ok) return <Result state={state} />;
  if (eligible) {
    return (
      <form action={action} className="flex flex-col items-end gap-2">
        <input type="hidden" name="registrationId" value={registrationId} />
        <input type="hidden" name="cohortId" value={cohortId} />
        <Button type="submit" loading={pending}>Approve<span className="sr-only"> completion for {name}</span></Button>
        {state && <Result state={state} />}
      </form>
    );
  }
  return (
    <details className="text-right">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">
        Approve anyway<span className="sr-only"> for {name}</span>
      </summary>
      <form action={action} className="mt-2 flex flex-col gap-2 text-left">
        <input type="hidden" name="registrationId" value={registrationId} />
        <input type="hidden" name="cohortId" value={cohortId} />
        <Field id={`why-${registrationId}`} label="Why approve below the rule?" hint="Printed nowhere, kept on record.">
          <Input id={`why-${registrationId}`} name="reason" maxLength={500} required aria-describedby={`why-${registrationId}-hint`} />
        </Field>
        {state && <Result state={state} />}
        <Button type="submit" variant="secondary" loading={pending}>Approve with reason</Button>
      </form>
    </details>
  );
}

export function RevokeCertificate({ certificateId, cohortId, number }: { certificateId: string; cohortId: string; number: string }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(revokeCertificateAction, null);
  if (state?.ok) return <Result state={state} />;
  return (
    <details className="text-right">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-micro font-semibold text-grey-700 underline underline-offset-4">
        Revoke<span className="sr-only"> certificate {number}</span>
      </summary>
      <form action={action} className="mt-2 flex flex-col gap-2 text-left">
        <input type="hidden" name="certificateId" value={certificateId} />
        <input type="hidden" name="cohortId" value={cohortId} />
        <Field id={`revoke-${certificateId}`} label="Reason" error={state?.fields?.reason}>
          <Input id={`revoke-${certificateId}`} name="reason" maxLength={500} required {...err(`revoke-${certificateId}`, state?.fields?.reason)} />
        </Field>
        {state && !state.fields && <Result state={state} />}
        <Button type="submit" variant="destructive" loading={pending}>Revoke {number}</Button>
      </form>
    </details>
  );
}
