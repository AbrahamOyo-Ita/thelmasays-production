"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { addQuoteLine, createQuoteDraft, removeQuoteLine, saveQuoteTerms, sendQuote,
  holdEngagementDate, saveEngagementQuoteSettings, type QuoteState } from "@/app/admin/(app)/operations/quotes/[enquiryId]/actions";

function Message({ value }: { value: QuoteState }) {
  return value && <p role="status" className={`mt-2 text-small ${value.ok ? "text-success-700" : "text-danger-700"}`}>{value.message}</p>;
}
export function NewQuoteForm({ enquiryId, keyValue }: { enquiryId: string; keyValue: string }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(createQuoteDraft, null);
  return <form action={action}><input type="hidden" name="enquiryId" value={enquiryId} /><input type="hidden" name="key" value={keyValue} />
    <Button type="submit" loading={pending}>Build a quote</Button><Message value={value} /></form>;
}
export function AddLineForm({ enquiryId, quoteId, catalogue, engagement = false }: { enquiryId: string; quoteId: string;
  catalogue: { id: string; kind: string; name: string; unit_price_kobo: string | null }[]; engagement?: boolean }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(addQuoteLine, null);
  const [kind, setKind] = useState("service");
  const [label, setLabel] = useState("");
  const [price, setPrice] = useState("");
  return <form action={action} className="mt-4 grid gap-3 rounded-card bg-grey-100 p-4 sm:grid-cols-2">
    <input type="hidden" name="enquiryId" value={enquiryId} /><input type="hidden" name="quoteId" value={quoteId} />
    <Field id="catalogue-choice" label="Approved item" hint="Or enter a custom line below.">
      <Select id="catalogue-choice" defaultValue="" onChange={(e) => {
        if (e.target.value.startsWith("preset:")) {
          const preset = e.target.value.slice(7);
          setLabel(preset === "fee" ? "Event fee" : preset === "travel" ? "Travel" : preset === "accommodation" ? "Accommodation" : "Per diem");
          setKind(preset === "travel" ? "transport" : preset === "fee" ? "service" : "extra");
          setPrice("");
          return;
        }
        const item = catalogue.find((i) => i.id === e.target.value);
        if (item) { setKind(item.kind); setLabel(item.name); setPrice(item.unit_price_kobo ? (BigInt(item.unit_price_kobo) / 100n).toString() : ""); }
      }}>
        <option value="">Custom line</option>
        {engagement && <><option value="preset:fee">Event fee</option><option value="preset:travel">Travel</option>
          <option value="preset:accommodation">Accommodation</option><option value="preset:per_diem">Per diem</option></>}
        {catalogue.map((i) => <option key={i.id} value={i.id}>{i.name}{i.unit_price_kobo ? "" : " (price needed)"}</option>)}
      </Select>
    </Field>
    <Field id="line-kind" label="Type"><Select id="line-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
      <option value="service">Service</option><option value="extra">Extra</option><option value="transport">Transport</option>
    </Select></Field>
    <Field id="line-label" label="Description"><Input id="line-label" name="label" required minLength={2} maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
    <Field id="line-quantity" label="Quantity"><Input id="line-quantity" name="quantity" type="number" min="1" max="1000" defaultValue="1" required /></Field>
    <Field id="line-price" label="Unit price ₦"><Input id="line-price" name="price" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
    <div className="flex items-end"><Button type="submit" loading={pending}>Add line</Button></div>
    <Message value={value} />
  </form>;
}

export function HoldEngagementForm({ enquiryId, keyValue }: { enquiryId: string; keyValue: string }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(holdEngagementDate, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="enquiryId" value={enquiryId} /><input type="hidden" name="key" value={keyValue} />
    <Field id="travel-before" label="Travel before (minutes)"><Input id="travel-before" name="before" type="number" min="0" max="1440" defaultValue="0" required /></Field>
    <Field id="travel-after" label="Travel after (minutes)"><Input id="travel-after" name="after" type="number" min="0" max="1440" defaultValue="0" required /></Field>
    <div className="sm:col-span-2"><Button type="submit" loading={pending}>Hold date for 72 hours</Button><Message value={value} /></div>
  </form>;
}

export function EngagementTermsSettingsForm({ enquiryId, settings }: { enquiryId: string;
  settings: { deposit_mode: string; deposit_percent: number; deposit_fixed_kobo: string | null; quote_valid_days: number } | null }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(saveEngagementQuoteSettings, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="enquiryId" value={enquiryId} />
    <Field id="deposit-mode" label="Deposit rule"><Select id="deposit-mode" name="mode" defaultValue={settings?.deposit_mode ?? "percentage"}>
      <option value="none">No deposit</option><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option>
    </Select></Field>
    <Field id="deposit-percent" label="Deposit percentage"><Input id="deposit-percent" name="percent" type="number" min="0" max="100" defaultValue={settings?.deposit_percent ?? ""} /></Field>
    <Field id="deposit-fixed" label="Fixed deposit ₦" optional><Input id="deposit-fixed" name="fixed" inputMode="decimal"
      defaultValue={settings?.deposit_fixed_kobo ? (BigInt(settings.deposit_fixed_kobo) / 100n).toString() : ""} /></Field>
    <Field id="quote-validity" label="Quote validity (days)"><Input id="quote-validity" name="validDays" type="number" min="1" max="90" defaultValue={settings?.quote_valid_days ?? ""} required /></Field>
    <div className="sm:col-span-2"><Button type="submit" variant="secondary" loading={pending}>Save deposit terms</Button><Message value={value} /></div>
  </form>;
}
export function RemoveLineForm({ enquiryId, lineId }: { enquiryId: string; lineId: string }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(removeQuoteLine, null);
  return <form action={action}><input type="hidden" name="enquiryId" value={enquiryId} /><input type="hidden" name="lineId" value={lineId} />
    <Button type="submit" variant="ghost" loading={pending}>Remove</Button><Message value={value} /></form>;
}
export function TermsForm({ enquiryId, quoteId, terms }: { enquiryId: string; quoteId: string; terms: string | null }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(saveQuoteTerms, null);
  return <form action={action} className="mt-4 grid gap-3"><input type="hidden" name="enquiryId" value={enquiryId} /><input type="hidden" name="quoteId" value={quoteId} />
    <Field id="quote-terms" label="Terms" optional><Textarea id="quote-terms" name="terms" maxLength={2000} defaultValue={terms ?? ""} /></Field>
    <div><Button type="submit" variant="secondary" loading={pending}>Save terms</Button></div><Message value={value} />
  </form>;
}
export function SendQuoteForm({ enquiryId, quoteId }: { enquiryId: string; quoteId: string }) {
  const [value, action, pending] = useActionState<QuoteState, FormData>(sendQuote, null);
  return <form action={action}><input type="hidden" name="enquiryId" value={enquiryId} /><input type="hidden" name="quoteId" value={quoteId} />
    <Button type="submit" loading={pending}>Send quote</Button><Message value={value} /></form>;
}
