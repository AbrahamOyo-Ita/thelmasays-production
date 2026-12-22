"use client";

import { useActionState } from "react";
import { transferTicketAction, type TransferState } from "@/app/t/[token]/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

export function TransferForm({ token, until }: { token: string; until: string }) {
  const [state, action, pending] = useActionState<TransferState, FormData>(transferTicketAction, null);
  if (state?.ok) return <p role="status" className="rounded-card bg-success-50 p-4 text-small font-semibold text-success-700">{state.message}</p>;
  const f = state?.fields ?? {};
  return (
    <details className="rounded-card bg-white p-5 ring-1 ring-grey-200">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-semibold text-burgundy-700">Can&apos;t make it? Pass this ticket on</summary>
      <form action={action} className="mt-3 flex flex-col gap-4" noValidate>
        <p className="text-small text-grey-700">You can pass it on until {until}. We email the new holder a fresh code, and this one stops working.</p>
        <input type="hidden" name="token" value={token} />
        <Field id="tr-name" label="Their full name" error={f.name}>
          <Input id="tr-name" name="name" maxLength={120} autoComplete="off" {...err("tr-name", f.name)} />
        </Field>
        <Field id="tr-email" label="Their email" error={f.email}>
          <Input id="tr-email" name="email" type="email" inputMode="email" autoComplete="off" {...err("tr-email", f.email)} />
        </Field>
        {state && !state.ok && !state.fields && <p role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">{state.message}</p>}
        <div><Button type="submit" variant="secondary" loading={pending}>Pass on my ticket</Button></div>
      </form>
    </details>
  );
}
