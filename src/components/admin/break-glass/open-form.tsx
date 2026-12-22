"use client";

import Link from "next/link";
import { useActionState } from "react";
import { openBreakGlassAction, type BreakGlassState } from "@/app/admin/(app)/settings/emergency-access/actions";
import { fieldProps, FormError, SubmitButton } from "@/components/admin/auth/bits";
import { Field } from "@/components/ui/field";

const control = "w-full rounded-input bg-grey-100 px-4 text-ui text-grey-950 focus:bg-white focus:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] aria-[invalid=true]:bg-danger-50";

export function OpenBreakGlassForm({ units }: { units: { id: string; name: string }[] }) {
  const [state, action] = useActionState<BreakGlassState, FormData>(openBreakGlassAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state?.error && (
        <div className="flex flex-col gap-2">
          <FormError message={state.error} />
          {state.reauth && <Link href={state.reauth} className="text-small font-semibold text-burgundy-700 underline underline-offset-4">Sign in again</Link>}
        </div>
      )}
      {state?.ok && <p role="status" className="rounded-input bg-success-50 px-4 py-3 text-small text-success-700">Emergency access is open for 1 hour. The owner has been alerted.</p>}
      <Field id="unitId" label="Business" error={f.unitId}>
        <select id="unitId" name="unitId" required defaultValue="" className={`${control} min-h-12`} {...fieldProps("unitId", f.unitId)}>
          <option value="" disabled>Choose a business</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </Field>
      <Field id="reason" label="Why do you need access?" hint="The owner sees this straight away. Be specific." error={f.reason}>
        <textarea id="reason" name="reason" rows={3} maxLength={500} required className={`${control} py-3`} {...(f.reason ? fieldProps("reason", f.reason) : { "aria-describedby": "reason-hint" })} />
      </Field>
      <SubmitButton className="!bg-danger-700 hover:!brightness-90">Open 1 hour of access</SubmitButton>
    </form>
  );
}
