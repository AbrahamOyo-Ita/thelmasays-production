"use client";

import { useActionState, useState } from "react";
import {
  endBannerAction, publishBlockAction, publishPolicyAction, saveBannerAction, saveBlockAction, savePolicyAction, type SiteState,
} from "@/app/admin/(app)/content/site/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

type Action = (s: SiteState, f: FormData) => Promise<SiteState>;

function Result({ state }: { state: SiteState }) {
  if (!state) return null;
  return <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>;
}

/** One-button form: publish, take down. */
export function ActionButton({ action, fields, label, variant = "primary" }: { action: "publishBlock" | "publishPolicy" | "endBanner"; fields: Record<string, string>; label: string; variant?: "primary" | "secondary" | "destructive" }) {
  const fn: Action = { publishBlock: publishBlockAction, publishPolicy: publishPolicyAction, endBanner: endBannerAction }[action];
  const [state, run, pending] = useActionState<SiteState, FormData>(fn, null);
  return (
    <form action={run} className="flex flex-col gap-2">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Button type="submit" variant={variant} disabled={pending}>{pending ? "Working…" : label}</Button>
      <Result state={state} />
    </form>
  );
}

export type BlockDraft = { key: string; name: string; line: string; points: string; ctaLabel: string; priceMode: "quote" | "from" | "fixed"; price: string; service: boolean };

export function BlockForm({ d }: { d: BlockDraft }) {
  const [state, run, pending] = useActionState<SiteState, FormData>(saveBlockAction, null);
  const [mode, setMode] = useState(d.priceMode);
  const f = state?.fields ?? {};
  const id = (n: string) => `${d.key}-${n}`;
  return (
    <form action={run} className="grid gap-4 md:grid-cols-2">
      <input type="hidden" name="key" value={d.key} />
      <Field id={id("name")} label="Name" error={f.name}><Input id={id("name")} name="name" defaultValue={d.name} maxLength={80} required /></Field>
      <Field id={id("cta")} label="Button text" hint="Name the outcome, like Request a clean." error={f.cta_label}><Input id={id("cta")} name="cta_label" defaultValue={d.ctaLabel} maxLength={40} required /></Field>
      <Field id={id("line")} label="Line" className="md:col-span-2" error={f.line}><Textarea id={id("line")} name="line" defaultValue={d.line} maxLength={240} rows={2} /></Field>
      {d.service ? (
        <Field id={id("points")} label="Points" hint="One per line, up to 5." className="md:col-span-2" error={f.points}><Textarea id={id("points")} name="points" defaultValue={d.points} rows={4} /></Field>
      ) : <input type="hidden" name="points" value="" />}
      <Field id={id("mode")} label="Price" hint="A price shows only after a publisher approves it." error={f.price_mode}>
        <Select id={id("mode")} name="price_mode" value={mode} onChange={(e) => setMode(e.target.value as BlockDraft["priceMode"])}>
          <option value="quote">Request a quote</option>
          <option value="from">From a price</option>
          <option value="fixed">Fixed price</option>
        </Select>
      </Field>
      {mode !== "quote" ? (
        <Field id={id("price")} label="Amount in naira" error={f.price}><Input id={id("price")} name="price" defaultValue={d.price} inputMode="decimal" placeholder="150,000" className="tabular" required /></Field>
      ) : <input type="hidden" name="price" value="" />}
      <div className="flex flex-col gap-2 md:col-span-2">
        <div><Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save draft"}</Button></div>
        <Result state={state} />
      </div>
    </form>
  );
}

export function PolicyForm({ slug, title, body }: { slug: string; title: string; body: string }) {
  const [state, run, pending] = useActionState<SiteState, FormData>(savePolicyAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} />
      <Field id={`${slug}-title`} label="Title" error={f.title}><Input id={`${slug}-title`} name="title" defaultValue={title} maxLength={80} required /></Field>
      <Field id={`${slug}-body`} label="Text" hint="Paste the reviewed text. ## for headings, a blank line between paragraphs." error={f.body}>
        <Textarea id={`${slug}-body`} name="body" defaultValue={body} rows={10} className="font-mono text-small" />
      </Field>
      <div><Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save draft"}</Button></div>
      <Result state={state} />
    </form>
  );
}

export function BannerForm({ start, end }: { start: string; end: string }) {
  const [state, run, pending] = useActionState<SiteState, FormData>(saveBannerAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={run} className="grid gap-4 md:grid-cols-2">
      <Field id="b-message" label="Message" className="md:col-span-2" error={f.message}><Input id="b-message" name="message" maxLength={140} required /></Field>
      <Field id="b-href" label="Link" optional hint="A site path like /events, or a full https link." error={f.href}><Input id="b-href" name="href" /></Field>
      <Field id="b-label" label="Link text" optional error={f.label}><Input id="b-label" name="label" maxLength={30} /></Field>
      <Field id="b-start" label="Starts (Lagos time)" error={f.startsAt}><Input id="b-start" name="startsAt" type="datetime-local" defaultValue={start} required /></Field>
      <Field id="b-end" label="Ends (Lagos time)" error={f.endsAt}><Input id="b-end" name="endsAt" type="datetime-local" defaultValue={end} required /></Field>
      <div className="flex flex-col gap-2 md:col-span-2">
        <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Put up banner"}</Button></div>
        <Result state={state} />
      </div>
    </form>
  );
}
