"use client";

import { useActionState, useRef } from "react";
import { addNoteAction, duplicateAction, type CustomerState } from "@/app/admin/(app)/customers/actions";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

function Result({ state }: { state: CustomerState }) {
  if (!state) return null;
  return <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>;
}

export function NoteForm({ customerId, units }: { customerId: string; units: { id: string; name: string }[] }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<CustomerState, FormData>(async (prev, form) => {
    const r = await addNoteAction(prev, form);
    if (r?.ok) ref.current?.reset();
    return r;
  }, null);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="customerId" value={customerId} />
      {units.length > 1 ? (
        <Field id="note-unit" label="Business" hint="Only staff of this business can read the note.">
          <Select id="note-unit" name="unitId">{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
        </Field>
      ) : (
        <input type="hidden" name="unitId" value={units[0]!.id} />
      )}
      <Field id="note-body" label="Note">
        <Textarea id="note-body" name="body" rows={3} maxLength={5000} placeholder="What happened, and what happens next" />
      </Field>
      <Button type="submit" loading={pending} loadingLabel="Adding" className="self-start">Add note</Button>
      <Result state={state} />
    </form>
  );
}

export function DuplicateActions({ keepId, otherId, candidateId, name }: { keepId: string; otherId: string; candidateId: string; name: string }) {
  const [state, action, pending] = useActionState<CustomerState, FormData>(duplicateAction, null);
  return (
    <form action={action} className="flex flex-col gap-2" onSubmit={(e) => {
      const d = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
      if (d === "merge" && !window.confirm(`Merge ${name} into this record? Their enquiries, invoices and notes move here. This cannot be undone.`)) e.preventDefault();
    }}>
      <input type="hidden" name="keepId" value={keepId} />
      <input type="hidden" name="otherId" value={otherId} />
      <input type="hidden" name="candidateId" value={candidateId} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="merge" variant="secondary" loading={pending} loadingLabel="Working">Merge into this record</Button>
        <Button type="submit" name="decision" value="dismiss" variant="ghost" disabled={pending}>Different person</Button>
      </div>
      <Result state={state} />
    </form>
  );
}
