"use client";

import { useActionState, useState } from "react";
import {
  createHerHavenProgrammeAction,
  decideAction,
  matchMentorAction,
  saveFormAction,
  saveMentorAction,
  type HerHavenState,
} from "@/app/admin/(app)/herhaven/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { FieldKind, FormField } from "@/domain/ops/herhaven";
import { cn } from "@/lib/cn";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

function Result({ state }: { state: HerHavenState }) {
  if (!state) return null;
  return (
    <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>
      {state.message}
    </p>
  );
}

const KINDS = [
  ["mentorship", "Mentorship"], ["leadership", "Leadership"], ["membership", "Membership"],
  ["workshop", "Workshop"], ["networking", "Networking"], ["initiative", "Initiative"],
] as const;

export function NewProgrammeForm({ unitId }: { unitId: string }) {
  const [state, action, pending] = useActionState<HerHavenState, FormData>(createHerHavenProgrammeAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="unitId" value={unitId} />
      <Field id="hp-kind" label="Type" error={f.kind}>
        <Select id="hp-kind" name="kind" defaultValue="mentorship">
          {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      <Field id="hp-title" label="Title" error={f.title}>
        <Input id="hp-title" name="title" maxLength={120} required {...err("hp-title", f.title)} />
      </Field>
      <Field id="hp-slug" label="Web address" hint="Lowercase words joined by hyphens, like mentorship-2027." error={f.slug}>
        <Input id="hp-slug" name="slug" maxLength={80} required {...(f.slug ? err("hp-slug", f.slug) : { "aria-describedby": "hp-slug-hint" })} />
      </Field>
      <Field id="hp-summary" label="Summary" optional hint="One or two sentences for the public page." error={f.summary}>
        <Textarea id="hp-summary" name="summary" rows={3} maxLength={600} aria-describedby="hp-summary-hint" />
      </Field>
      <Result state={state?.fields ? null : state} />
      <div><Button type="submit" loading={pending}>Create programme</Button></div>
    </form>
  );
}

const FIELD_KINDS: { v: FieldKind; l: string }[] = [
  { v: "text", l: "Short answer" }, { v: "long_text", l: "Long answer" }, { v: "choice", l: "Choice" }, { v: "date", l: "Date" }, { v: "file", l: "File upload" },
];

let seq = 0;
const newId = (taken: string[]) => {
  let id: string;
  do id = `q${++seq}`; while (taken.includes(id));
  return id;
};

/** HHV-002: a fixed set of field types. No free-form builder: label, type, required, options and help only. */
export function FormBuilder({ programmeId, initial }: { programmeId: string; initial: FormField[] }) {
  const [state, action, pending] = useActionState<HerHavenState, FormData>(saveFormAction, null);
  const [fields, setFields] = useState<FormField[]>(initial);
  const update = (i: number, patch: Partial<FormField>) => setFields((fs) => fs.map((f, k) => (k === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: -1 | 1) => setFields((fs) => {
    const j = i + d;
    if (j < 0 || j >= fs.length) return fs;
    const next = [...fs];
    [next[i], next[j]] = [next[j]!, next[i]!];
    return next;
  });
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="programmeId" value={programmeId} />
      <input type="hidden" name="fields" value={JSON.stringify(fields.map((f) => ({ ...f, options: f.kind === "choice" ? f.options.filter(Boolean) : [] })))} />
      {fields.length === 0 && <p className="text-small text-grey-500">No questions yet. Name, email and phone are always asked.</p>}
      <ol className="flex flex-col gap-3">
        {fields.map((f, i) => (
          <li key={f.id} className="rounded-card bg-grey-100/70 p-4">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Question {i + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <Field id={`q-${f.id}-label`} label={`Question ${i + 1}`}>
                  <Input id={`q-${f.id}-label`} value={f.label} maxLength={120} onChange={(e) => update(i, { label: e.target.value })} />
                </Field>
                <Field id={`q-${f.id}-kind`} label="Answer type">
                  <Select id={`q-${f.id}-kind`} value={f.kind} onChange={(e) => update(i, { kind: e.target.value as FieldKind })}>
                    {FIELD_KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
                  </Select>
                </Field>
              </div>
              {f.kind === "choice" && (
                <Field id={`q-${f.id}-options`} label="Options" hint="One per line, 2 to 12.">
                  <Textarea id={`q-${f.id}-options`} rows={3} value={f.options.join("\n")} aria-describedby={`q-${f.id}-options-hint`}
                    onChange={(e) => update(i, { options: e.target.value.split("\n").map((o) => o.slice(0, 80)).slice(0, 12) })} />
                </Field>
              )}
              <Field id={`q-${f.id}-help`} label="Help text" optional>
                <Input id={`q-${f.id}-help`} value={f.help} maxLength={200} onChange={(e) => update(i, { help: e.target.value })} />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <label className="mr-auto flex min-h-11 items-center gap-2 text-small font-semibold">
                  <input type="checkbox" className="size-5 accent-burgundy-700" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} />
                  Required
                </label>
                <Button type="button" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0}>Up<span className="sr-only">: question {i + 1}</span></Button>
                <Button type="button" variant="ghost" onClick={() => move(i, 1)} disabled={i === fields.length - 1}>Down<span className="sr-only">: question {i + 1}</span></Button>
                <Button type="button" variant="ghost" onClick={() => setFields((fs) => fs.filter((_, k) => k !== i))}>Remove<span className="sr-only"> question {i + 1}</span></Button>
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={fields.length >= 12}
          onClick={() => setFields((fs) => [...fs, { id: newId(fs.map((x) => x.id)), label: "", kind: "text", required: false, help: "", options: [] }])}>
          Add a question
        </Button>
        <Button type="submit" loading={pending}>Save questions</Button>
      </div>
      <Result state={state} />
    </form>
  );
}

const DECISION_LABEL: Record<string, { label: string; variant: "primary" | "secondary" | "ghost" | "destructive" }> = {
  under_review: { label: "Mark under review", variant: "secondary" },
  accepted: { label: "Accept", variant: "primary" },
  waitlisted: { label: "Waitlist", variant: "secondary" },
  declined: { label: "Decline", variant: "ghost" },
  withdrawn: { label: "Withdraw on their behalf", variant: "ghost" },
};

export function DecisionForm({ id, next }: { id: string; next: string[] }) {
  const [state, action, pending] = useActionState<HerHavenState, FormData>(decideAction, null);
  if (!next.length) return null;
  const order = ["accepted", "under_review", "waitlisted", "declined", "withdrawn"].filter((s) => next.includes(s));
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <Field id="decision-note" label="Note for the team" optional hint="Kept on the record. The applicant does not see it.">
        <Textarea id="decision-note" name="note" rows={2} maxLength={1000} aria-describedby="decision-note-hint" />
      </Field>
      <div className="flex flex-wrap gap-2">
        {order.map((s) => (
          <Button key={s} type="submit" name="to" value={s} variant={DECISION_LABEL[s]!.variant} disabled={pending}>{DECISION_LABEL[s]!.label}</Button>
        ))}
      </div>
      <Result state={state} />
    </form>
  );
}

export function MentorForm({ unitId }: { unitId: string }) {
  const [state, action, pending] = useActionState<HerHavenState, FormData>(saveMentorAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="unitId" value={unitId} />
      <Field id="mentor-name" label="Mentor's name" error={f.name}>
        <Input id="mentor-name" name="name" maxLength={120} required {...err("mentor-name", f.name)} />
      </Field>
      <Field id="mentor-focus" label="Focus" optional hint="For example Retail, Finance, Tech.">
        <Input id="mentor-focus" name="focus" maxLength={200} aria-describedby="mentor-focus-hint" />
      </Field>
      <Result state={state?.fields ? null : state} />
      <div><Button type="submit" variant="secondary" loading={pending}>Add mentor</Button></div>
    </form>
  );
}

export function MatchForm({ id, mentors }: { id: string; mentors: { id: string; name: string; focus: string }[] }) {
  const [state, action, pending] = useActionState<HerHavenState, FormData>(matchMentorAction, null);
  const f = state?.fields ?? {};
  if (!mentors.length) return <p className="text-small text-grey-500">Add mentors on the HerHaven page first.</p>;
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field id="match-mentor" label="Mentor" error={f.mentorId}>
        <Select id="match-mentor" name="mentorId" defaultValue="" {...err("match-mentor", f.mentorId)}>
          <option value="" disabled>Choose a mentor</option>
          {mentors.map((m) => <option key={m.id} value={m.id}>{m.name}{m.focus ? `, ${m.focus}` : ""}</option>)}
        </Select>
      </Field>
      <Field id="match-reason" label="Why this match?" error={f.reason}>
        <Textarea id="match-reason" name="reason" rows={2} maxLength={500} {...err("match-reason", f.reason)} />
      </Field>
      <Result state={state?.fields ? null : state} />
      <div><Button type="submit" loading={pending}>Match mentor</Button></div>
    </form>
  );
}
