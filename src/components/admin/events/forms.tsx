"use client";

import { useActionState } from "react";
import {
  cancelOrderAction, eventStatusAction, resendTicketsAction, saveEventAction, savePromoAction, saveTicketTypeAction, type EventsState,
} from "@/app/admin/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import type { TicketStyle } from "@/lib/email-template";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

function Result({ state }: { state: EventsState }) {
  if (!state) return null;
  return (
    <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>
      {state.message}
    </p>
  );
}

export type EventFormValues = {
  id: string; unitId: string; name: string; slug: string; theme: string; summary: string; venue: string; address: string;
  startsAt: string; endsAt: string; salesOpenAt: string; salesCloseAt: string; capacity: number; policies: string; ticketStyle?: TicketStyle;
};

/** D-077: the four ticket looks. Each swatch is a tiny ticket in that style, so staff see what guests get. */
const STYLE_CHOICES: { value: TicketStyle; label: string; hint: string; field: string; ink: string; line: string }[] = [
  { value: "signature", label: "Signature", hint: "Deep burgundy", field: "bg-burgundy-900", ink: "bg-white", line: "bg-pink-300" },
  { value: "blush", label: "Blush", hint: "Soft pink", field: "bg-pink-100", ink: "bg-burgundy-900", line: "bg-burgundy-700" },
  { value: "midnight", label: "Midnight", hint: "Black and pink", field: "bg-grey-950", ink: "bg-white", line: "bg-pink-300" },
  { value: "porcelain", label: "Porcelain", hint: "Clean and light", field: "bg-porcelain", ink: "bg-grey-950", line: "bg-burgundy-700" },
];

function TicketStylePicker({ name, defaultValue, idPrefix }: { name: string; defaultValue: TicketStyle; idPrefix: string }) {
  return (
    <fieldset>
      <legend className="text-small font-semibold text-grey-950">Ticket style</legend>
      <p className="mt-0.5 text-small text-grey-500">How tickets look on the ticket page and in the email guests receive.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {STYLE_CHOICES.map((c) => (
          <label key={c.value} htmlFor={`${idPrefix}-${c.value}`}
            className="group relative flex cursor-pointer flex-col gap-2 rounded-card border border-grey-200 bg-white p-2.5 transition-colors duration-200 hover:border-grey-300 has-checked:border-burgundy-700 has-checked:ring-2 has-checked:ring-burgundy-700/20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-burgundy-700">
            <input id={`${idPrefix}-${c.value}`} type="radio" name={name} value={c.value} defaultChecked={c.value === defaultValue} className="sr-only" />
            <span aria-hidden="true" className="block overflow-hidden rounded-tile ring-1 ring-grey-200">
              <span className={cn("flex h-14 flex-col justify-end gap-1.5 p-2.5", c.field)}>
                <span className={cn("block h-1.5 w-3/4 rounded-full", c.ink)} />
                <span className={cn("block h-1 w-1/3 rounded-full", c.line)} />
              </span>
              <span className="flex h-6 items-center justify-between border-t border-dashed border-grey-200 bg-white px-2.5">
                <span className="block size-3 rounded-[2px] bg-grey-950" />
                <span className="block h-1 w-1/3 rounded-full bg-grey-200" />
              </span>
            </span>
            <span className="px-0.5"><span className="block text-small font-semibold text-grey-950">{c.label}</span><span className="block text-micro text-grey-500">{c.hint}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function EventForm({ units, event }: { units: { id: string; name: string }[]; event?: EventFormValues }) {
  const [state, action, pending] = useActionState<EventsState, FormData>(saveEventAction, null);
  const f = state?.fields ?? {};
  const e = event;
  const id = (k: string) => `${e?.id ?? "new-event"}-${k}`;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={e?.id ?? ""} />
      {!e && units.length > 1 ? (
        <Field id={id("unit")} label="Business" error={f.unitId}>
          <Select id={id("unit")} name="unitId" defaultValue={units[0]?.id}>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="unitId" value={e?.unitId ?? units[0]?.id ?? ""} />
      )}
      <Field id={id("name")} label="Event name" error={f.name}>
        <Input id={id("name")} name="name" defaultValue={e?.name} placeholder="HerHaven Conference 2027" maxLength={120} {...err(id("name"), f.name)} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("slug")} label="Web address" hint="Like conference-2027." error={f.slug}>
          <Input id={id("slug")} name="slug" defaultValue={e?.slug} maxLength={80} {...err(id("slug"), f.slug)} />
        </Field>
        <Field id={id("theme")} label="Theme" optional>
          <Input id={id("theme")} name="theme" defaultValue={e?.theme} maxLength={200} />
        </Field>
      </div>
      <Field id={id("summary")} label="Summary" optional hint="Shown on the public page." error={f.summary}>
        <Textarea id={id("summary")} name="summary" rows={3} maxLength={1000} defaultValue={e?.summary} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("venue")} label="Venue" optional>
          <Input id={id("venue")} name="venue" defaultValue={e?.venue} maxLength={200} />
        </Field>
        <Field id={id("address")} label="Address" optional>
          <Input id={id("address")} name="address" defaultValue={e?.address} maxLength={300} />
        </Field>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("startsAt")} label="Starts" error={f.startsAt}>
          <Input id={id("startsAt")} name="startsAt" type="datetime-local" defaultValue={e?.startsAt} {...err(id("startsAt"), f.startsAt)} />
        </Field>
        <Field id={id("endsAt")} label="Ends" error={f.endsAt}>
          <Input id={id("endsAt")} name="endsAt" type="datetime-local" defaultValue={e?.endsAt} {...err(id("endsAt"), f.endsAt)} />
        </Field>
        <Field id={id("salesOpenAt")} label="Sales open" optional hint="Empty: as soon as you publish." error={f.salesOpenAt}>
          <Input id={id("salesOpenAt")} name="salesOpenAt" type="datetime-local" defaultValue={e?.salesOpenAt} />
        </Field>
        <Field id={id("salesCloseAt")} label="Sales close" optional hint="Empty: when the event starts." error={f.salesCloseAt}>
          <Input id={id("salesCloseAt")} name="salesCloseAt" type="datetime-local" defaultValue={e?.salesCloseAt} {...err(id("salesCloseAt"), f.salesCloseAt)} />
        </Field>
      </div>
      {!e && (
        <Field id={id("entry")} label="Entry" hint="Free events still take a name per person, so the door has a list.">
          <Select id={id("entry")} name="entry" defaultValue="free">
            <option value="free">Free, registration required</option>
            <option value="paid">Paid tickets</option>
          </Select>
        </Field>
      )}
      <Field id={id("capacity")} label="Venue capacity" hint="A hard cap across every ticket type." error={f.capacity}>
        <Input id={id("capacity")} name="capacity" type="number" min={1} inputMode="numeric" defaultValue={e?.capacity ?? 300} className="max-w-48" {...err(id("capacity"), f.capacity)} />
      </Field>
      <Field id={id("policies")} label="Ticket policies" optional hint="Refunds, transfers, age limits. Shown before buying.">
        <Textarea id={id("policies")} name="policies" rows={4} maxLength={3000} defaultValue={e?.policies} />
      </Field>
      <input type="hidden" name="currentStyle" value={e?.ticketStyle ?? "signature"} />
      <TicketStylePicker name="ticketStyle" defaultValue={e?.ticketStyle ?? "signature"} idPrefix={id("style")} />
      <Result state={state} />
      <div><Button type="submit" loading={pending}>{e ? "Save event" : "Create event"}</Button></div>
    </form>
  );
}

const NEXT: Record<string, { to: string; label: string; variant?: "secondary" | "ghost" }[]> = {
  draft: [{ to: "published", label: "Publish and start selling" }, { to: "cancelled", label: "Cancel event", variant: "ghost" }],
  published: [{ to: "completed", label: "Mark as completed", variant: "secondary" }, { to: "draft", label: "Back to draft", variant: "ghost" }, { to: "cancelled", label: "Cancel event", variant: "ghost" }],
};

export function EventStatusButtons({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState<EventsState, FormData>(eventStatusAction, null);
  const next = NEXT[status] ?? [];
  if (!next.length) return null;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {next.map((n) => (
          <Button key={n.to} type="submit" name="to" value={n.to} variant={n.variant ?? "primary"} disabled={pending}>{n.label}</Button>
        ))}
      </div>
      <Result state={state} />
    </form>
  );
}

export type TicketTypeValues = {
  id: string; name: string; description: string; price: string; quantity: number; perOrderLimit: number; salesStartAt: string; salesEndAt: string;
  visibility: "public" | "code"; position: number; active: boolean; sold: number;
};

export function TicketTypeForm({ eventId, type }: { eventId: string; type?: TicketTypeValues }) {
  const [state, action, pending] = useActionState<EventsState, FormData>(saveTicketTypeAction, null);
  const f = state?.fields ?? {};
  const t = type;
  const id = (k: string) => `${t?.id ?? "new-tt"}-${k}`;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <input type="hidden" name="eventId" value={eventId} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("name")} label="Ticket name" error={f.name}>
          <Input id={id("name")} name="name" defaultValue={t?.name} placeholder="Standard" maxLength={80} {...err(id("name"), f.name)} />
        </Field>
        <Field id={id("price")} label="Price in naira" hint={t?.sold ? "Locked: tickets are sold." : "0 for free."} error={f.price}>
          <Input id={id("price")} name="price" inputMode="decimal" defaultValue={t?.price ?? ""} placeholder="25,000" readOnly={Boolean(t?.sold)} {...err(id("price"), f.price)} />
        </Field>
      </div>
      <Field id={id("description")} label="What it includes" optional>
        <Input id={id("description")} name="description" defaultValue={t?.description} maxLength={300} />
      </Field>
      <div className="grid gap-4 grid-cols-2">
        <Field id={id("quantity")} label="How many" error={f.quantity}>
          <Input id={id("quantity")} name="quantity" type="number" min={t?.sold ?? 0} inputMode="numeric" defaultValue={t?.quantity ?? 100} {...err(id("quantity"), f.quantity)} />
        </Field>
        <Field id={id("limit")} label="Most per order" error={f.perOrderLimit}>
          <Input id={id("limit")} name="perOrderLimit" type="number" min={1} max={20} inputMode="numeric" defaultValue={t?.perOrderLimit ?? 5} {...err(id("limit"), f.perOrderLimit)} />
        </Field>
        <Field id={id("salesStartAt")} label="On sale from" optional>
          <Input id={id("salesStartAt")} name="salesStartAt" type="datetime-local" defaultValue={t?.salesStartAt} />
        </Field>
        <Field id={id("salesEndAt")} label="On sale until" optional hint="Early bird ends here.">
          <Input id={id("salesEndAt")} name="salesEndAt" type="datetime-local" defaultValue={t?.salesEndAt} />
        </Field>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id("visibility")} label="Who can buy">
          <Select id={id("visibility")} name="visibility" defaultValue={t?.visibility ?? "public"}>
            <option value="public">Anyone</option>
            <option value="code">Only with a code (sponsors, speakers)</option>
          </Select>
        </Field>
        <Field id={id("accessCode")} label="Access code" optional hint={t?.visibility === "code" ? "Leave empty to keep the current code." : "Needed for code-only tickets."} error={f.accessCode}>
          <Input id={id("accessCode")} name="accessCode" maxLength={64} autoComplete="off" {...err(id("accessCode"), f.accessCode)} />
        </Field>
      </div>
      <input type="hidden" name="position" value={t?.position ?? 0} />
      {t && (
        <label className="flex min-h-11 items-center gap-3 text-small font-semibold">
          <input type="checkbox" name="active" defaultChecked={t.active} className="size-5 accent-burgundy-700" /> On sale
        </label>
      )}
      <Result state={state} />
      <div><Button type="submit" loading={pending} variant={t ? "secondary" : "primary"}>{t ? "Save ticket type" : "Add ticket type"}</Button></div>
    </form>
  );
}

export function PromoForm({ eventId }: { eventId: string }) {
  const [state, action, pending] = useActionState<EventsState, FormData>(savePromoAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="eventId" value={eventId} />
      <div className="grid grid-cols-2 gap-4">
        <Field id="promo-code" label="Code" error={f.code}>
          <Input id="promo-code" name="code" maxLength={24} placeholder="EARLY" autoComplete="off" className="uppercase" {...err("promo-code", f.code)} />
        </Field>
        <Field id="promo-kind" label="Discount">
          <Select id="promo-kind" name="kind" defaultValue="percent">
            <option value="percent">Percentage</option>
            <option value="fixed">Naira off</option>
          </Select>
        </Field>
        <Field id="promo-amount" label="Amount" hint="Like 10 for 10%, or 5,000." error={f.amount}>
          <Input id="promo-amount" name="amount" inputMode="decimal" {...err("promo-amount", f.amount)} />
        </Field>
        <Field id="promo-max" label="Uses" optional hint="Empty for no limit.">
          <Input id="promo-max" name="maxUses" type="number" min={1} inputMode="numeric" />
        </Field>
      </div>
      <Result state={state} />
      <div><Button type="submit" variant="secondary" loading={pending}>Add code</Button></div>
    </form>
  );
}

export function OrderActions({ id, eventId, reference, status }: { id: string; eventId: string; reference: string; status: string }) {
  const [resent, resend, resending] = useActionState<EventsState, FormData>(resendTicketsAction, null);
  const [cancelled, cancel, cancelling] = useActionState<EventsState, FormData>(cancelOrderAction, null);
  if (cancelled?.ok) return <Result state={cancelled} />;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4">
        {status === "confirmed" && (
          <form action={resend}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" disabled={resending} className="inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700 underline underline-offset-4 disabled:opacity-60">
              Resend tickets<span className="sr-only"> for {reference}</span>
            </button>
          </form>
        )}
        {status !== "cancelled" && (
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-small font-semibold text-grey-700 underline underline-offset-4">
              Cancel<span className="sr-only"> order {reference}</span>
            </summary>
            <form action={cancel} className="mt-2 flex flex-col gap-2">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="eventId" value={eventId} />
              <Field id={`reason-${id}`} label="Reason">
                <Input id={`reason-${id}`} name="reason" maxLength={500} required />
              </Field>
              <div><Button type="submit" variant="secondary" loading={cancelling}>Cancel order</Button></div>
            </form>
          </details>
        )}
      </div>
      <Result state={resent} />
      {cancelled && !cancelled.ok && <Result state={cancelled} />}
    </div>
  );
}
