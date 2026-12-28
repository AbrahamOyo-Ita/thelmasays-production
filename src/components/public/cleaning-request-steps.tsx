"use client";

import { useEffect, useRef } from "react";
import Link from "@/components/ui/link";
import { PROPERTY_TYPES, TIME_WINDOWS, AREA_OTHER } from "@/domain/ops/cleaning-options";
import type { CleaningResult } from "@/app/(public)/actions";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { RadioCard } from "@/components/ui/radio-card";
import { DemoLabel } from "@/components/ui/labels";
import { whatsappLink } from "@/lib/site";
import type { StepProps } from "./cleaning-request-form";

/**
 * Steps 2 and 3 and the confirmation of the CLN request form. A separate chunk that loads when the customer first
 * touches the form (with the schema), so the page itself ships only step 1 (D-075, NFR-PERF-02).
 */

export function SpaceStep({ v, set, errors, minDate, areas, demoAreas }: StepProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <Field id="propertyType" label="Property type" error={errors.propertyType}>
        <Select id="propertyType" value={v.propertyType} onChange={(e) => set("propertyType", e.target.value)} aria-invalid={!!errors.propertyType || undefined} aria-describedby={errors.propertyType ? "propertyType-error" : undefined}>
          <option value="">Choose one</option>
          {PROPERTY_TYPES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
      </Field>
      <Field id="rooms" label="Number of rooms" hint="Count bedrooms, living areas, offices and kitchens." error={errors.rooms}>
        <Input id="rooms" inputMode="numeric" pattern="[0-9]*" value={v.rooms} onChange={(e) => set("rooms", e.target.value.replace(/\D/g, ""))} aria-invalid={!!errors.rooms || undefined} aria-describedby={errors.rooms ? "rooms-error" : "rooms-hint"} />
      </Field>
      <Field id="preferredDate" label="Preferred date" error={errors.preferredDate}>
        <Input id="preferredDate" type="date" min={minDate} value={v.preferredDate} onChange={(e) => set("preferredDate", e.target.value)} aria-invalid={!!errors.preferredDate || undefined} aria-describedby={errors.preferredDate ? "preferredDate-error" : undefined} />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-small font-semibold text-grey-950">Time window</legend>
        <div className="grid grid-cols-2 gap-3">
          {TIME_WINDOWS.map((w) => (
            <div key={w.value} id={`window-${w.value}`} tabIndex={-1} className="outline-none">
              <RadioCard name="timeWindow" value={w.value} checked={v.timeWindow === w.value} onChange={(x) => set("timeWindow", x)} title={w.title} description={w.description} />
            </div>
          ))}
        </div>
        {errors.timeWindow && <p className="text-small text-danger-700">{errors.timeWindow}</p>}
      </fieldset>
      <Field id="area" label="Area" error={errors.area} hint={v.area === AREA_OTHER ? "We will check if we can reach you and confirm in your quote." : undefined} className="sm:col-span-2">
        <Select id="area" value={v.area} onChange={(e) => set("area", e.target.value)} aria-invalid={!!errors.area || undefined} aria-describedby={errors.area ? "area-error" : v.area === AREA_OTHER ? "area-hint" : undefined}>
          <option value="">Choose your area</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </Select>
      </Field>
      {demoAreas && <p className="sm:col-span-2 text-small text-grey-500">Demo service areas. The team will confirm availability with your quote.</p>}
      <Field id="address" label="Street address" error={errors.address} className="sm:col-span-2">
        <Input id="address" autoComplete="street-address" value={v.address} onChange={(e) => set("address", e.target.value)} aria-invalid={!!errors.address || undefined} aria-describedby={errors.address ? "address-error" : undefined} />
      </Field>
      <Field id="landmark" label="Nearest landmark" hint="For example: opposite the filling station on Marian Road." error={errors.landmark} className="sm:col-span-2">
        <Input id="landmark" value={v.landmark} onChange={(e) => set("landmark", e.target.value)} aria-invalid={!!errors.landmark || undefined} aria-describedby={errors.landmark ? "landmark-error" : "landmark-hint"} />
      </Field>
      <Field id="accessNotes" label="Access notes" optional hint="Gate codes, parking, pets, anything the team should know." error={errors.accessNotes} className="sm:col-span-2">
        <Textarea id="accessNotes" value={v.accessNotes} onChange={(e) => set("accessNotes", e.target.value)} aria-describedby={errors.accessNotes ? "accessNotes-error" : "accessNotes-hint"} />
      </Field>
    </div>
  );
}

export function ContactStep({ v, set, errors }: StepProps) {
  return (
    <div className="grid gap-6">
      <Field id="name" label="Your name" error={errors.name}>
        <Input id="name" autoComplete="name" value={v.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name || undefined} aria-describedby={errors.name ? "name-error" : undefined} />
      </Field>
      <Field id="phone" label="Phone number" hint="We will call or WhatsApp you about this request only." error={errors.phone}>
        <div className="flex">
          <span className="inline-flex min-h-12 items-center rounded-l-input border-r border-grey-200 bg-grey-100 px-3 text-ui text-grey-700" aria-hidden="true">
            +234
          </span>
          <Input id="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="803 123 4567" value={v.phone} onChange={(e) => set("phone", e.target.value)} className="rounded-l-none" aria-invalid={!!errors.phone || undefined} aria-describedby={errors.phone ? "phone-error" : "phone-hint"} />
        </div>
      </Field>
      <Field id="email" label="Email" optional hint="For your quote and receipt." error={errors.email}>
        <Input id="email" type="email" inputMode="email" autoComplete="email" value={v.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email || undefined} aria-describedby={errors.email ? "email-error" : "email-hint"} />
      </Field>
      <div className="flex flex-col gap-2">
        <label htmlFor="consent" className="flex cursor-pointer items-start gap-3 rounded-card border border-grey-200 p-4 has-[:checked]:border-burgundy-700 has-[:checked]:bg-pink-50">
          <input id="consent" type="checkbox" checked={v.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--color-burgundy-700)]" aria-invalid={!!errors.consent || undefined} aria-describedby={errors.consent ? "consent-error" : undefined} />
          <span className="text-small text-grey-700">
            Contact me about this cleaning request by phone, WhatsApp or email. We use your details only for this request.
          </span>
        </label>
        {errors.consent && (
          <p id="consent-error" className="text-small text-danger-700">
            {errors.consent}
          </p>
        )}
      </div>
      <p className="text-small text-grey-500">
        Why we ask: your phone lets the team confirm the visit. Read the privacy notice (in legal review).
      </p>
    </div>
  );
}

export function Confirmation({ result, firstName }: { result: Extract<CleaningResult, { ok: true }>; firstName: string }) {
  const wa = whatsappLink(`Hello Crystal Clean, my request reference is ${result.reference}.`);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-media bg-pink-50 p-8 md:p-12">
        <p className="eyebrow text-burgundy-700">Request received</p>
        <h2 ref={headingRef} tabIndex={-1} className="mt-4 text-h1 outline-none">
          Thank you{firstName ? `, ${firstName}` : ""}. <em className="serif-em">We have it.</em>
        </h2>
        <div className="mt-8 flex flex-wrap items-center gap-4 border-y border-pink-100 py-6">
          <div>
            <p className="text-small text-grey-700">Your reference</p>
            <p className="tabular font-display text-[2.5rem] leading-none tracking-wide text-burgundy-700">{result.reference}</p>
          </div>
          {result.demo && <DemoLabel className="ml-auto" />}
        </div>
        {result.outOfArea && (
          <p className="mt-6 rounded-card bg-white p-4 text-small text-grey-950">
            Your address is outside our usual service areas. We will confirm whether we can reach you in your quote.
          </p>
        )}
        <dl className="mt-8 grid gap-5 sm:grid-cols-3">
          <div>
            <dt className="eyebrow text-grey-500">Where it is now</dt>
            <dd className="mt-2 text-grey-950">Submitted for review</dd>
          </div>
          <div>
            <dt className="eyebrow text-grey-500">What happens next</dt>
            <dd className="mt-2 text-grey-950">A manager reviews it and sends your quote</dd>
          </div>
          <div>
            <dt className="eyebrow text-grey-500">When</dt>
            <dd className="mt-2 text-grey-950">Usually within one working day</dd>
          </div>
        </dl>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link href={result.statusPath} className={buttonClass("primary", "lg")}>
            Track my request
          </Link>
          <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "lg")}>
            Message us on WhatsApp
          </a>
        </div>
        <p className="mt-6 text-small text-grey-700">
          Bookmark the tracking page: it works for 90 days and only with your private link. <Link href="/account/sign-up" className="inline-link">Create a free account</Link> with the same email to keep every request in one place.
        </p>
      </div>
    </div>
  );
}
