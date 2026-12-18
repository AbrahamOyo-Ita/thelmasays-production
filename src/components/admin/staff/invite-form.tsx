"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { sendStaffInvite, type InviteState } from "@/app/admin/(app)/settings/staff/actions";
import { cn } from "@/lib/cn";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

export function InviteForm({ roles, units, canManage }: { roles: { key: string; name: string }[]; units: { id: string; name: string }[]; canManage: boolean }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(sendStaffInvite, null);
  // Clear the form after a successful send (render-phase reset).
  const [formKey, setFormKey] = useState(0);
  const [seen, setSeen] = useState<number | undefined>(undefined);
  if (state?.ok && state.at !== seen) {
    setSeen(state.at);
    setFormKey((k) => k + 1);
  }
  const f = state?.fields ?? {};
  return (
    <form key={formKey} action={action} noValidate className="mt-5 grid gap-4 rounded-panel bg-white shadow-panel p-5 sm:grid-cols-2">
      <Field id="invite-email" label="Email" error={f.email} className="sm:col-span-2">
        <Input id="invite-email" name="email" type="email" autoComplete="off" required placeholder="name@example.com" {...err("invite-email", f.email)} />
      </Field>
      <Field id="invite-role" label="Role" error={f.role}>
        <Select id="invite-role" name="role" required defaultValue="" {...err("invite-role", f.role)}>
          <option value="" disabled>
            Choose a role
          </option>
          {roles.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="invite-unit" label="Business" error={f.unit}>
        <Select id="invite-unit" name="unit" required defaultValue={units.length === 1 && !canManage ? units[0]!.id : ""} {...err("invite-unit", f.unit)}>
          <option value="" disabled>
            Choose a business
          </option>
          {canManage && <option value="all">Every business</option>}
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Button type="submit" loading={pending} className="self-start">
          Send invitation
        </Button>
        <p role="status" className={cn("min-h-5 text-small", state?.ok ? "text-success-700" : "text-danger-700")}>
          {state?.message}
        </p>
      </div>
    </form>
  );
}
