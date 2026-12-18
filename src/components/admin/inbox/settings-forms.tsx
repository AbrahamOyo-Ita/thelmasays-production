"use client";

import { useActionState, useState, useTransition } from "react";
import { removeDeviceAction, savePreferencesAction, setPushPreferenceAction, type PrefState } from "@/app/admin/(app)/settings/notifications/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";

function Result({ state }: { state: PrefState }) {
  if (!state) return null;
  return (
    <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>
      {state.message}
    </p>
  );
}

export function QuietHoursForm({ quietStart, quietEnd, highInQuiet, digest, disabled }: { quietStart: string; quietEnd: string; highInQuiet: boolean; digest: boolean; disabled?: boolean }) {
  const [state, action, pending] = useActionState<PrefState, FormData>(savePreferencesAction, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <Field id="quietStart" label="Quiet from">
          <Input id="quietStart" name="quietStart" type="time" defaultValue={quietStart} required disabled={disabled} />
        </Field>
        <Field id="quietEnd" label="Until">
          <Input id="quietEnd" name="quietEnd" type="time" defaultValue={quietEnd} required disabled={disabled} />
        </Field>
      </div>
      <Check name="highInQuiet" defaultChecked={highInQuiet} disabled={disabled} label="Hold High alerts in quiet hours too" sub="Critical alerts always come through." />
      <Check name="digest" defaultChecked={digest} disabled={disabled} label="Morning digest by email at 7:00 AM" sub="Everything held overnight, grouped by business." />
      <Result state={state} />
      <div>
        <Button type="submit" loading={pending} disabled={disabled}>Save quiet hours</Button>
      </div>
    </form>
  );
}

function Check({ name, label, sub, defaultChecked, disabled }: { name: string; label: string; sub: string; defaultChecked: boolean; disabled?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} className="mt-1 size-5 shrink-0 accent-burgundy-700" />
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-small text-grey-500">{sub}</span>
      </span>
    </label>
  );
}

/** One row: default, on or off for a category or a business (NTF-010). */
export function PushChoice({ id, label, hint, scope, value, defaultLabel, disabled }: {
  id: string;
  label: string;
  hint?: string;
  scope: { unitId: string | null; category: string | null };
  value: boolean | null;
  defaultLabel: string;
  disabled?: boolean;
}) {
  const [current, setCurrent] = useState(value === null ? "default" : value ? "on" : "off");
  const [state, setState] = useState<PrefState>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="font-semibold">{label}</label>
        {hint && <p className="text-micro text-grey-500">{hint}</p>}
        {state && !state.ok && <p role="status" className="text-micro text-danger-700">{state.message}</p>}
      </div>
      <select
        id={id}
        value={current}
        disabled={disabled || pending}
        onChange={(e) => {
          const v = e.target.value;
          setCurrent(v);
          start(async () => setState(await setPushPreferenceAction(scope, v)));
        }}
        className="min-h-11 rounded-pill border border-grey-200 bg-white px-4 text-small font-semibold"
      >
        <option value="default">{defaultLabel}</option>
        <option value="on">Push on</option>
        <option value="off">Inbox only</option>
      </select>
    </div>
  );
}

export function RemoveDevice({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<PrefState>(null);
  if (state?.ok) return <p role="status" className="text-micro text-success-700">{state.message}</p>;
  return (
    <Button variant="ghost" loading={pending} loadingLabel={`Removing ${label}`} onClick={() => start(async () => setState(await removeDeviceAction(id)))}>
      Remove<span className="sr-only"> {label}</span>
    </Button>
  );
}
