"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { saveArea, saveCatalogueItem, saveServiceRule, saveCancellationPolicy, type SettingsState } from "@/app/admin/(app)/settings/crystal-clean/actions";

const nairaInput = (value: string | null) => { if (!value) return ""; const k = BigInt(value); return `${k / 100n}.${(k % 100n).toString().padStart(2, "0")}`; };

function Message({ state }: { state: SettingsState }) {
  return state && <p role="status" className={`text-small ${state.ok ? "text-success-700" : "text-danger-700"}`}>{state.message}</p>;
}

export function AreaForm({ area }: { area?: { id: string; city: string; area: string; active: boolean } }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveArea, null);
  const id = area?.id ?? "new";
  return (
    <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="id" value={area?.id ?? ""} />
      <Field id={`city-${id}`} label="City"><Input id={`city-${id}`} name="city" required defaultValue={area?.city ?? ""} /></Field>
      <Field id={`area-${id}`} label="Area"><Input id={`area-${id}`} name="area" required defaultValue={area?.area ?? ""} /></Field>
      <div className="flex items-center gap-2">
        <label className="text-small"><input type="checkbox" name="active" value="true" defaultChecked={area?.active ?? true} className="mr-1 accent-[var(--color-burgundy-700)]" />Active</label>
        <Button type="submit" loading={pending}>{area ? "Save" : "Add area"}</Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function ServiceRuleForm({ service }: { service: { service_key: string; name: string; deposit_mode: string; deposit_percent: number; deposit_fixed_kobo: string | null; quote_valid_days: number } }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveServiceRule, null);
  return (
    <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4 sm:grid-cols-4 sm:items-end">
      <input type="hidden" name="service" value={service.service_key} />
      <div><p className="font-semibold">{service.name}</p><p className="text-micro text-grey-500">No price is assumed.</p></div>
      <Field id={`mode-${service.service_key}`} label="Deposit rule">
        <Select id={`mode-${service.service_key}`} name="mode" defaultValue={service.deposit_mode}>
          <option value="percentage">Percentage</option><option value="fixed">Fixed amount</option><option value="none">None</option>
        </Select>
      </Field>
      <Field id={`percent-${service.service_key}`} label="Percent">
        <Input id={`percent-${service.service_key}`} name="percent" type="number" min="0" max="100" defaultValue={service.deposit_percent} required />
      </Field>
      <Field id={`fixed-${service.service_key}`} label="Fixed ₦">
        <Input id={`fixed-${service.service_key}`} name="fixed" inputMode="decimal" defaultValue={nairaInput(service.deposit_fixed_kobo)} />
      </Field>
      <Field id={`valid-${service.service_key}`} label="Quote validity, days">
        <Input id={`valid-${service.service_key}`} name="days" type="number" min="1" max="90" defaultValue={service.quote_valid_days} required />
      </Field>
      <Button type="submit" loading={pending}>Save rule</Button>
      <Message state={state} />
    </form>
  );
}

export function CatalogueForm({ item }: { item?: { id: string; kind: string; name: string; unit_price_kobo: string | null; active: boolean } }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveCatalogueItem, null);
  const id = item?.id ?? "new";
  return (
    <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4 sm:grid-cols-4 sm:items-end">
      <input type="hidden" name="id" value={item?.id ?? ""} />
      <Field id={`kind-${id}`} label="Type"><Select id={`kind-${id}`} name="kind" defaultValue={item?.kind ?? "service"}>
        <option value="service">Service</option><option value="extra">Extra</option><option value="transport">Transport</option>
      </Select></Field>
      <Field id={`item-${id}`} label="Name"><Input id={`item-${id}`} name="name" required defaultValue={item?.name ?? ""} /></Field>
      <Field id={`price-${id}`} label="Price ₦" hint="Leave blank until approved.">
        <Input id={`price-${id}`} name="price" inputMode="decimal" defaultValue={nairaInput(item?.unit_price_kobo ?? null)} />
      </Field>
      <div className="flex items-center gap-2">
        <label className="text-small"><input type="checkbox" name="active" value="true" defaultChecked={item?.active ?? true} className="mr-1 accent-[var(--color-burgundy-700)]" />Active</label>
        <Button type="submit" loading={pending}>{item ? "Save" : "Add item"}</Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function CancellationPolicyForm({ policy }: { policy: { cutoff_hours: number | null; refund_percent: number | null } | null }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveCancellationPolicy, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2 sm:items-end">
    <Field id="cancel-cutoff" label="Notice cutoff, hours"><Input id="cancel-cutoff" name="cutoff" type="number" min="0" max="720" required defaultValue={policy?.cutoff_hours ?? ""} /></Field>
    <Field id="cancel-refund" label="Refund before cutoff, percent"><Input id="cancel-refund" name="refund" type="number" min="0" max="100" required defaultValue={policy?.refund_percent ?? ""} /></Field>
    <div><Button type="submit" loading={pending}>Save cancellation policy</Button><Message state={state} /></div>
  </form>;
}
