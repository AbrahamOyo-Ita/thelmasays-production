"use client";

import Link from "@/components/ui/link";
import { useRef, useState, useEffect } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { CATEGORY_LABEL, VENDOR_CATEGORIES } from "@/domain/evt/vendor-categories";
import { track } from "@/lib/analytics";

type ErrorBody = { error?: { message?: string; fields?: Record<string, string> } };
const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

/** EVT-201: posts multipart with an Idempotency-Key (one per attempt). */
export function VendorForm({ eventId, eventName, backHref }: { eventId: string; eventName: string; backHref: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<{ reference: string; demo: boolean } | null>(null);
  const key = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Focus after React has committed the success view (a next-frame focus raced the render under load).
  useEffect(() => {
    if (done) headingRef.current?.focus();
  }, [done]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setFields({});
    key.current ??= crypto.randomUUID();
    try {
      const res = await fetch("/api/events/vendors", { method: "POST", body: new FormData(e.currentTarget), headers: { "Idempotency-Key": key.current } });
      if (res.ok) {
        void track("form_submitted", { form_id: "vendor_application", unit: "events" });
        setDone((await res.json()) as { reference: string; demo: boolean });
        return;
      }
      const body = (await res.json().catch(() => ({}))) as ErrorBody;
      setError(body.error?.message ?? "We could not send your application. Try again in a minute.");
      setFields(body.error?.fields ?? {});
      if (res.status !== 409) key.current = null;
    } catch {
      setError("You seem to be offline. Check your connection and send again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-media bg-porcelain p-8 md:p-10" role="status">
        <p className="eyebrow text-grey-500">Application sent</p>
        <h2 ref={headingRef} tabIndex={-1} className="mt-3 font-display text-[2rem] leading-tight outline-none">Thank you. We have your application.</h2>
        <p className="mt-3 text-grey-700">
          Your reference is <strong className="tabular">{done.reference}</strong>. A person reviews every application for {eventName}. If you are approved, we email a pay link for your space. It works for 72 hours.
        </p>
        {done.demo && <p className="mt-3 text-small text-grey-500">Demo content: nothing was stored.</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account/sign-up" className={buttonClass("primary", "md")}>Create an account to follow it</Link>
          <Link href={backHref} className={buttonClass("secondary", "md")}>Back to the event</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} data-track-form="vendor_application" data-unit="events" className="flex flex-col gap-8" noValidate aria-describedby={error ? "vendor-error" : undefined}>
      <input type="hidden" name="eventId" value={eventId} />
      {error && <p id="vendor-error" role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">{error}</p>}
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-2 font-display text-[1.375rem]">Your business</legend>
        <Field id="businessName" label="Business name" error={fields.businessName}>
          <Input id="businessName" name="businessName" maxLength={120} autoComplete="organization" {...err("businessName", fields.businessName)} />
        </Field>
        <Field id="category" label="What you sell" error={fields.category}>
          <Select id="category" name="category" defaultValue="" {...err("category", fields.category)}>
            <option value="" disabled>Choose one</option>
            {VENDOR_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </Select>
        </Field>
        <Field id="products" label="Products" hint="What will be on your table, and the price range." error={fields.products}>
          <Textarea id="products" name="products" rows={4} maxLength={1000} {...(fields.products ? err("products", fields.products) : { "aria-describedby": "products-hint" })} />
        </Field>
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-2 font-display text-[1.375rem]">Your space</legend>
        <Field id="spaceNeeds" label="What you need" optional hint="Tables, a rail, room for a queue.">
          <Textarea id="spaceNeeds" name="spaceNeeds" rows={2} maxLength={500} aria-describedby="spaceNeeds-hint" />
        </Field>
        <Field id="needsPower" label="Do you need power?">
          <Select id="needsPower" name="needsPower" defaultValue="no">
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </Select>
        </Field>
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-2 font-display text-[1.375rem]">Documents</legend>
        <p className="-mt-3 text-small text-grey-500">Optional. Up to 2 files, like your CAC certificate or food handler card. JPG, PNG or PDF, under 4 MB each.</p>
        {[1, 2].map((n) => (
          <div key={n} className="grid gap-3 rounded-card bg-porcelain p-4 md:grid-cols-2">
            <Field id={`doc${n}Label`} label={`Document ${n}: what it is`} optional>
              <Input id={`doc${n}Label`} name={`doc${n}Label`} maxLength={80} placeholder={n === 1 ? "CAC certificate" : "Food handler card"} />
            </Field>
            <Field id={`doc${n}`} label={`Document ${n}: file`} optional error={fields[`doc${n}`]}>
              <Input id={`doc${n}`} name={`doc${n}`} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="py-2.5" {...err(`doc${n}`, fields[`doc${n}`])} />
            </Field>
          </div>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-2 font-display text-[1.375rem]">About you</legend>
        <Field id="contactName" label="Full name" error={fields.contactName}>
          <Input id="contactName" name="contactName" autoComplete="name" maxLength={120} {...err("contactName", fields.contactName)} />
        </Field>
        <Field id="email" label="Email" hint="We send the decision and pay link here." error={fields.email}>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" {...(fields.email ? err("email", fields.email) : { "aria-describedby": "email-hint" })} />
        </Field>
        <Field id="phone" label="Phone" optional error={fields.phone}>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" {...err("phone", fields.phone)} />
        </Field>
      </fieldset>
      <div><Button type="submit" size="lg" loading={pending}>Send my vendor application</Button></div>
    </form>
  );
}
