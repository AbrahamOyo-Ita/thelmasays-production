"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { addEnquiryNote, type ActionState } from "@/app/admin/(app)/enquiries/actions";
import { ActionMessage } from "./action-message";

export function NoteForm({ id, unitName }: { id: string; unitName: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addEnquiryNote, null);
  // Clear the textarea after a successful save by remounting it.
  const [formKey, setFormKey] = useState(0);
  const [seenAt, setSeenAt] = useState<number | undefined>(undefined);
  if (state?.ok && state.at !== seenAt) {
    setSeenAt(state.at);
    setFormKey((k) => k + 1);
  }
  return (
    <form action={action} className="flex flex-col gap-3" key={formKey}>
      <input type="hidden" name="id" value={id} />
      <Field id="enq-note" label="Add a note" hint={`Only ${unitName} staff can see this.`} error={state && !state.ok ? state.message : undefined}>
        <Textarea id="enq-note" name="body" required maxLength={5000} aria-describedby={state && !state.ok ? "enq-note-error" : "enq-note-hint"} aria-invalid={state && !state.ok ? true : undefined} />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" loading={pending}>
          Add note
        </Button>
        {state?.ok && <ActionMessage state={state} />}
      </div>
    </form>
  );
}
