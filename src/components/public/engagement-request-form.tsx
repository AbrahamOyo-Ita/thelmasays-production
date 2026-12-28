"use client";

import Link from "@/components/ui/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { DemoLabel } from "@/components/ui/labels";
import { submitEngagementRequest } from "@/app/(public)/work-with-thelma/actions";
import { track } from "@/lib/analytics";

type Unit = "compere" | "speaking";
type FormValues = { organiser: string; organisation: string; eventName: string; eventType: string;
  startsAt: string; endsAt: string; venue: string; city: string; audienceSize: string;
  budgetRange: string; recordingPermission: boolean; travelRequired: boolean;
  topic: string; audienceProfile: string; name: string; email: string; phone: string };
const initial: FormValues = { organiser: "", organisation: "", eventName: "", eventType: "", startsAt: "", endsAt: "",
  venue: "", city: "", audienceSize: "", budgetRange: "", recordingPermission: false,
  travelRequired: false, topic: "", audienceProfile: "", name: "", email: "", phone: "" };

export function EngagementRequestForm({ unit }: { unit: Unit }) {
  const [values, setValues] = useState(initial);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ reference: string; demo: boolean; statusPath?: string } | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  const set = (field: keyof FormValues, value: string | boolean) => setValues((before) => ({ ...before, [field]: value }));
  const label = unit === "compere" ? "Compere" : "Speaking";

  async function submit() {
    setBusy(true);
    setMessage("");
    setFields({});
    const response = await submitEngagementRequest({ ...values, unit, audienceSize: Number(values.audienceSize),
      startsAt: `${values.startsAt}:00+01:00`, endsAt: `${values.endsAt}:00+01:00`,
      phone: values.phone || undefined, idempotencyKey: key });
    if (response.ok) {
      void track("form_submitted", { form_id: `${unit}_request`, unit });
      setResult({ reference: response.reference, demo: response.demo, statusPath: response.statusPath });
    }
    else { setMessage(response.message); setFields(response.fields ?? {}); }
    setBusy(false);
  }

  if (result) return <div role="status" className="rounded-card bg-grey-100 p-6 text-grey-950">
    {result.demo && <DemoLabel className="mb-4" />}
    <h2 className="font-display text-h3">Your request is in</h2>
    <p className="mt-3">Your reference is <strong>{result.reference}</strong>. We will contact you about the details.</p>
    {result.statusPath && <>
      <p className="mt-2 text-small text-grey-700">Keep this link: it works for 90 days and only for you.</p>
      <ButtonLink href={result.statusPath} className="mt-5" arrow>Track my request</ButtonLink>
      <p className="mt-4 text-small text-grey-700"><Link href="/account/sign-up" className="inline-link">Create a free account</Link> with the same email to keep every request in one place.</p>
    </>}
  </div>;

  return <div className="rounded-card bg-white p-6 shadow-[0_8px_32px_rgba(0,0,0,0.04)] md:p-8">
    <p className="eyebrow text-burgundy-700">Step {step} of 2</p>
    <h2 className="mt-2 font-display text-h3">{step === 1 ? `Tell us about your ${label.toLowerCase()} event` : "How can we reach you?"}</h2>
    {step === 1 ? <form data-track-form={`${unit}_request`} data-unit={unit} className="mt-6 grid gap-5 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void track("form_step_completed", { form_id: `${unit}_request`, step: 1 }); setStep(2); }}>
      <Field id="organiser" label="Organiser"><Input id="organiser" required value={values.organiser} onChange={(event) => set("organiser", event.target.value)} /></Field>
      <Field id="organisation" label="Organisation"><Input id="organisation" required value={values.organisation} onChange={(event) => set("organisation", event.target.value)} /></Field>
      <Field id="eventName" label="Event name"><Input id="eventName" required value={values.eventName} onChange={(event) => set("eventName", event.target.value)} /></Field>
      <Field id="eventType" label="Event type"><Input id="eventType" required value={values.eventType} onChange={(event) => set("eventType", event.target.value)} /></Field>
      <Field id="startsAt" label="Start date and time (West Africa Time)"><Input id="startsAt" type="datetime-local" required value={values.startsAt} onChange={(event) => set("startsAt", event.target.value)} /></Field>
      <Field id="endsAt" label="End date and time (West Africa Time)"><Input id="endsAt" type="datetime-local" required value={values.endsAt} onChange={(event) => set("endsAt", event.target.value)} /></Field>
      <Field id="venue" label="Venue"><Input id="venue" required value={values.venue} onChange={(event) => set("venue", event.target.value)} /></Field>
      <Field id="city" label="City"><Input id="city" required value={values.city} onChange={(event) => set("city", event.target.value)} /></Field>
      <Field id="audienceSize" label="Expected audience size"><Input id="audienceSize" type="number" min="1" required value={values.audienceSize} onChange={(event) => set("audienceSize", event.target.value)} /></Field>
      <Field id="budgetRange" label="Budget range"><Input id="budgetRange" required value={values.budgetRange} onChange={(event) => set("budgetRange", event.target.value)} /></Field>
      {unit === "speaking" && <>
        <Field id="topic" label="Speaking topic"><Input id="topic" required value={values.topic} onChange={(event) => set("topic", event.target.value)} /></Field>
        <Field id="audienceProfile" label="Audience profile"><Textarea id="audienceProfile" required value={values.audienceProfile} onChange={(event) => set("audienceProfile", event.target.value)} /></Field>
      </>}
      <div className="md:col-span-2 space-y-3">
        <label className="flex min-h-11 items-center gap-3 text-grey-950"><input type="checkbox" checked={values.recordingPermission} onChange={(event) => set("recordingPermission", event.target.checked)} /> May this event be recorded?</label>
        <label className="flex min-h-11 items-center gap-3 text-grey-950"><input type="checkbox" checked={values.travelRequired} onChange={(event) => set("travelRequired", event.target.checked)} /> Will travel be needed?</label>
      </div>
      <div className="md:col-span-2"><Button type="submit">Continue</Button></div>
    </form> : <form data-track-form={`${unit}_request`} data-unit={unit} className="mt-6 space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <Field id="name" label="Your name" error={fields.name}><Input id="name" required autoComplete="name" value={values.name} onChange={(event) => set("name", event.target.value)} /></Field>
      <Field id="email" label="Email" error={fields.email}><Input id="email" type="email" required autoComplete="email" value={values.email} onChange={(event) => set("email", event.target.value)} /></Field>
      <Field id="phone" label="Phone" optional error={fields.phone}><Input id="phone" type="tel" autoComplete="tel" placeholder="+234…" value={values.phone} onChange={(event) => set("phone", event.target.value)} /></Field>
      <div className="flex flex-wrap gap-3"><Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button>
        <Button type="submit" loading={busy}>Send {label.toLowerCase()} request</Button></div>
    </form>}
    {message && <p role="alert" className="mt-5 text-danger-700">{message}</p>}
  </div>;
}
