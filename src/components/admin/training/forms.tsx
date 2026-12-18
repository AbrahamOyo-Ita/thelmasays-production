"use client";

import { useActionState } from "react";
import { cancelRegistrationAction, cohortStatusAction, saveCohortAction, saveProgrammeAction, type TrainingState } from "@/app/admin/(app)/training/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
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

export function ProgrammeForm({ units, programme }: {
  units: { id: string; name: string }[];
  programme?: { id: string; unitId: string; title: string; slug: string; summary: string };
}) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(saveProgrammeAction, null);
  const f = state?.fields ?? {};
  const p = programme;
  const id = (k: string) => `${p?.id ?? "new"}-${k}`;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={p?.id ?? ""} />
      {units.length > 1 || !p ? (
        <Field id={id("unit")} label="Business" error={f.unitId}>
          <Select id={id("unit")} name="unitId" defaultValue={p?.unitId ?? units.find((u) => u.name === "Training")?.id ?? units[0]?.id}>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="unitId" value={p.unitId} />
      )}
      <Field id={id("title")} label="Title" error={f.title}>
        <Input id={id("title")} name="title" defaultValue={p?.title} maxLength={120} required {...err(id("title"), f.title)} />
      </Field>
      <Field id={id("slug")} label="Web address" hint="Lowercase words joined by hyphens, like hr-basics." error={f.slug}>
        <Input id={id("slug")} name="slug" defaultValue={p?.slug} maxLength={80} required {...err(id("slug"), f.slug)} />
      </Field>
      <Field id={id("summary")} label="Summary" optional hint="One or two sentences shown on the public page." error={f.summary}>
        <Textarea id={id("summary")} name="summary" rows={3} maxLength={600} defaultValue={p?.summary} />
      </Field>
      <Result state={state} />
      <div>
        <Button type="submit" loading={pending}>{p ? "Save programme" : "Create programme"}</Button>
      </div>
    </form>
  );
}

export type CohortFormValues = {
  id: string; name: string; startsOn: string; endsOn: string; schedule: string; location: string; capacity: number; fee: string; closesAt: string;
};

export function CohortForm({ programmeId, cohort }: { programmeId: string; cohort?: CohortFormValues }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(saveCohortAction, null);
  const f = state?.fields ?? {};
  const c = cohort;
  const id = (k: string) => `${c?.id ?? programmeId}-${k}`;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <input type="hidden" name="programmeId" value={programmeId} />
      <Field id={id("name")} label="Cohort name" error={f.name}>
        <Input id={id("name")} name="name" defaultValue={c?.name} placeholder="January 2027" maxLength={80} {...err(id("name"), f.name)} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("startsOn")} label="Starts" error={f.startsOn}>
          <Input id={id("startsOn")} name="startsOn" type="date" defaultValue={c?.startsOn} {...err(id("startsOn"), f.startsOn)} />
        </Field>
        <Field id={id("endsOn")} label="Ends" error={f.endsOn}>
          <Input id={id("endsOn")} name="endsOn" type="date" defaultValue={c?.endsOn} {...err(id("endsOn"), f.endsOn)} />
        </Field>
      </div>
      <Field id={id("schedule")} label="When it meets" optional hint="Like Saturdays, 10:00 AM to 1:00 PM.">
        <Input id={id("schedule")} name="schedule" defaultValue={c?.schedule} maxLength={200} />
      </Field>
      <Field id={id("location")} label="Where" optional hint="A venue in Calabar, or Online.">
        <Input id={id("location")} name="location" defaultValue={c?.location} maxLength={200} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("capacity")} label="Seats" error={f.capacity}>
          <Input id={id("capacity")} name="capacity" type="number" min={1} max={10000} inputMode="numeric" defaultValue={c?.capacity ?? 20} {...err(id("capacity"), f.capacity)} />
        </Field>
        <Field id={id("fee")} label="Fee in naira" hint="0 for free." error={f.fee}>
          <Input id={id("fee")} name="fee" inputMode="decimal" defaultValue={c?.fee ?? ""} placeholder="60,000" {...err(id("fee"), f.fee)} />
        </Field>
      </div>
      <Field id={id("closesAt")} label="Registration closes" optional hint="Leave empty to close when the cohort starts.">
        <Input id={id("closesAt")} name="closesAt" type="datetime-local" defaultValue={c?.closesAt} />
      </Field>
      <Result state={state} />
      <div>
        <Button type="submit" loading={pending}>{c ? "Save cohort" : "Create cohort"}</Button>
      </div>
    </form>
  );
}

const NEXT: Record<string, { to: string; label: string; variant?: "secondary" | "ghost" }[]> = {
  draft: [{ to: "open", label: "Open registration" }, { to: "cancelled", label: "Cancel cohort", variant: "ghost" }],
  open: [{ to: "closed", label: "Close registration", variant: "secondary" }, { to: "running", label: "Mark as running", variant: "secondary" }, { to: "cancelled", label: "Cancel cohort", variant: "ghost" }],
  closed: [{ to: "open", label: "Reopen registration", variant: "secondary" }, { to: "running", label: "Mark as running" }, { to: "cancelled", label: "Cancel cohort", variant: "ghost" }],
  running: [{ to: "completed", label: "Mark as completed" }],
};

export function CohortStatus({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(cohortStatusAction, null);
  const next = NEXT[status] ?? [];
  if (!next.length) return null;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {next.map((n) => (
          <Button key={n.to} type="submit" name="to" value={n.to} variant={n.variant ?? "primary"} disabled={pending}>
            {n.label}
          </Button>
        ))}
      </div>
      <Result state={state} />
    </form>
  );
}

export function CancelRegistration({ id, cohortId, reference }: { id: string; cohortId: string; reference: string }) {
  const [state, action, pending] = useActionState<TrainingState, FormData>(cancelRegistrationAction, null);
  if (state?.ok) return <Result state={state} />;
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">
        Cancel<span className="sr-only"> registration {reference}</span>
      </summary>
      <form action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="cohortId" value={cohortId} />
        <Field id={`reason-${id}`} label="Reason" error={state?.fields?.reason}>
          <Input id={`reason-${id}`} name="reason" maxLength={500} {...err(`reason-${id}`, state?.fields?.reason)} />
        </Field>
        {state && !state.ok && !state.fields && <Result state={state} />}
        <div>
          <Button type="submit" variant="destructive" loading={pending}>Cancel {reference}</Button>
        </div>
      </form>
    </details>
  );
}
