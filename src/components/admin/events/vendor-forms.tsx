"use client";

import { useActionState } from "react";
import { decideVendorAction, saveSlotAction, type EventsState } from "@/app/admin/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";

function Result({ state }: { state: EventsState }) {
  if (!state) return null;
  return <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>;
}
const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

export function SlotForm({ eventId, slot }: { eventId: string; slot?: { id: string; name: string; description: string; fee: string; hasPower: boolean; active: boolean } }) {
  const [state, action, pending] = useActionState<EventsState, FormData>(saveSlotAction, null);
  const f = state?.fields ?? {};
  const id = (k: string) => `${slot?.id ?? "new-slot"}-${k}`;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={slot?.id ?? ""} />
      <input type="hidden" name="eventId" value={eventId} />
      <div className="grid grid-cols-2 gap-4">
        <Field id={id("name")} label="Space name" error={f.name}>
          <Input id={id("name")} name="name" defaultValue={slot?.name} placeholder="A1" maxLength={60} {...err(id("name"), f.name)} />
        </Field>
        <Field id={id("fee")} label="Fee in naira" hint="0 for free." error={f.fee}>
          <Input id={id("fee")} name="fee" inputMode="decimal" defaultValue={slot?.fee ?? ""} placeholder="50,000" {...err(id("fee"), f.fee)} />
        </Field>
      </div>
      <Field id={id("description")} label="Where and what size" optional>
        <Input id={id("description")} name="description" defaultValue={slot?.description} maxLength={200} placeholder="Corner, 2 tables" />
      </Field>
      <div className="flex flex-wrap gap-x-6">
        <label className="flex min-h-11 items-center gap-3 text-small font-semibold">
          <input type="checkbox" name="hasPower" defaultChecked={slot?.hasPower} className="size-5 accent-burgundy-700" /> Has power
        </label>
        {slot && (
          <label className="flex min-h-11 items-center gap-3 text-small font-semibold">
            <input type="checkbox" name="active" defaultChecked={slot.active} className="size-5 accent-burgundy-700" /> Available
          </label>
        )}
      </div>
      <Result state={state} />
      <div><Button type="submit" variant="secondary" loading={pending}>{slot ? "Save space" : "Add space"}</Button></div>
    </form>
  );
}

const ACTIONS: Record<string, { to: string; label: string; variant?: "secondary" | "ghost" | "destructive"; slot?: boolean; reason?: boolean }[]> = {
  submitted: [{ to: "approved", label: "Approve into space", slot: true }, { to: "under_review", label: "Mark under review", variant: "secondary" }, { to: "rejected", label: "Decline", variant: "ghost", reason: true }],
  under_review: [{ to: "approved", label: "Approve into space", slot: true }, { to: "rejected", label: "Decline", variant: "ghost", reason: true }],
  approved: [{ to: "cancelled", label: "Cancel", variant: "ghost", reason: true }],
  awaiting_payment: [{ to: "cancelled", label: "Cancel and release space", variant: "ghost", reason: true }],
  confirmed: [{ to: "space_assigned", label: "Assign space", slot: true }, { to: "cancelled", label: "Cancel", variant: "ghost", reason: true }, { to: "refunded", label: "Mark refunded", variant: "ghost", reason: true }],
  space_assigned: [{ to: "space_assigned", label: "Move to another space", variant: "secondary", slot: true }, { to: "completed", label: "Mark completed", variant: "secondary" }, { to: "refunded", label: "Mark refunded", variant: "ghost", reason: true }],
};

export function VendorDecision({ id, eventId, status, slotId, slots }: {
  id: string; eventId: string; status: string; slotId: string | null; slots: { id: string; label: string; free: boolean }[];
}) {
  const [state, action, pending] = useActionState<EventsState, FormData>(decideVendorAction, null);
  const acts = ACTIONS[status] ?? [];
  if (!acts.length) return null;
  const needsSlot = acts.some((a) => a.slot);
  const needsReason = acts.some((a) => a.reason);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="eventId" value={eventId} />
      <div className="grid gap-3 md:grid-cols-2">
        {needsSlot && (
          <Field id={`slot-${id}`} label="Space">
            <Select id={`slot-${id}`} name="slotId" defaultValue={slotId ?? ""}>
              <option value="">Choose a space</option>
              {slots.map((s) => <option key={s.id} value={s.id} disabled={!s.free && s.id !== slotId}>{s.label}{!s.free && s.id !== slotId ? " (taken)" : ""}</option>)}
            </Select>
          </Field>
        )}
        {needsReason && (
          <Field id={`note-${id}`} label="Reason" optional hint="Needed to decline, cancel or refund.">
            <Input id={`note-${id}`} name="note" maxLength={500} />
          </Field>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {acts.map((a) => <Button key={a.label} type="submit" name="to" value={a.to} variant={a.variant ?? "primary"} disabled={pending}>{a.label}</Button>)}
      </div>
      <Result state={state} />
    </form>
  );
}
