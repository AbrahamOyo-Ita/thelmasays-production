"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { CLEANING_SERVICES, PROPERTY_TYPES, SERVICE_AREAS, TIME_WINDOWS, AREA_OTHER } from "@/domain/ops/cleaning-options";
import { submitCleaningRequest, type CleaningResult } from "@/app/(public)/actions";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Field, Input, RadioCard, Textarea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox } from "@/components/ui/controls";
import { DemoLabel } from "@/components/ui/labels";
import { whatsappLink } from "@/lib/site";
import { cn } from "@/lib/cn";

const DRAFT_KEY = "ts.cc-request.draft.v1";
const STEPS = ["Service", "Your space", "Contact"] as const;

type Values = {
  service: string;
  propertyType: string;
  rooms: string;
  preferredDate: string;
  timeWindow: string;
  area: string;
  address: string;
  landmark: string;
  accessNotes: string;
  name: string;
  phone: string;
  email: string;
  consent: boolean;
  idempotencyKey: string;
};

const empty = (): Values => ({
  service: "",
  propertyType: "",
  rooms: "",
  preferredDate: "",
  timeWindow: "",
  area: "",
  address: "",
  landmark: "",
  accessNotes: "",
  name: "",
  phone: "",
  email: "",
  consent: false,
  idempotencyKey: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "",
});

const labels: Record<string, string> = {
  service: "Service",
  propertyType: "Property type",
  rooms: "Number of rooms",
  preferredDate: "Preferred date",
  timeWindow: "Time window",
  area: "Area",
  address: "Street address",
  landmark: "Landmark",
  accessNotes: "Access notes",
  name: "Your name",
  phone: "Phone number",
  email: "Email",
  consent: "Consent",
  idempotencyKey: "Request",
};

const firstFieldId: Record<string, string> = { service: "service-residential", timeWindow: "window-morning", consent: "consent" };

type Draft = { values: Values; step: number };

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (!d?.values) return null;
    return { values: { ...empty(), ...d.values, idempotencyKey: d.values.idempotencyKey || empty().idempotencyKey }, step: Math.min(Math.max(d.step ?? 0, 0), 2) };
  } catch {
    return null;
  }
}

function tomorrowInLagos(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(Date.now() + 24 * 3600 * 1000));
}

/** Client-only (see cleaning-request-loader): reads the saved draft in its initial state (CLN-001). */
export function CleaningRequestForm() {
  const [initialDraft] = useState(loadDraft);
  const [step, setStep] = useState(initialDraft?.step ?? 0);
  const [v, setV] = useState<Values>(() => initialDraft?.values ?? empty());
  const [photos, setPhotos] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [restored, setRestored] = useState(initialDraft !== null);
  const [minDate] = useState(tomorrowInLagos);
  const [result, setResult] = useState<Extract<CleaningResult, { ok: true }> | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // CLN-001: keep the draft in local storage as the customer types.
  useEffect(() => {
    if (result) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ values: v, step }));
    } catch {}
  }, [v, step, result]);

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    if (errors[k]) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => key !== k)));
  };

  // The Zod schema loads on first use, keeping it out of the initial bundle on the page customers land on.
  const schemaRef = useRef<typeof import("@/domain/ops/cleaning-request") | null>(null);
  async function loadSchema() {
    schemaRef.current ??= await import("@/domain/ops/cleaning-request");
    return schemaRef.current;
  }
  useEffect(() => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const kick = () => void loadSchema();
    if (idle) idle(kick);
    else setTimeout(kick, 1500);
  }, []);

  async function validate(s: number): Promise<Record<string, string>> {
    const mod = await loadSchema();
    const schema = [mod.stepService, mod.stepSpace, mod.stepContact][s]!;
    const payload = { ...v, photoCount: photos.length, email: v.email || undefined, accessNotes: v.accessNotes || undefined };
    const r = schema.safeParse(payload);
    if (r.success) return {};
    const out: Record<string, string> = {};
    for (const i of r.error.issues) {
      const k = String(i.path[0]);
      out[k] ??= i.message;
    }
    return out;
  }

  function showErrors(errs: Record<string, string>) {
    setErrors(errs);
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  async function next() {
    const errs = await validate(step);
    if (Object.keys(errs).length) return showErrors(errs);
    setErrors({});
    setStep((s) => s + 1);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function back() {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  async function submit() {
    // CLN-002: one request per key, and the button ignores double taps while in flight.
    if (submitting.current) return;
    submitting.current = true;
    const errs = await validate(2);
    if (Object.keys(errs).length) {
      submitting.current = false;
      return showErrors(errs);
    }
    setServerError(null);
    startTransition(async () => {
      try {
        const res = await submitCleaningRequest({
          ...v,
          email: v.email || undefined,
          accessNotes: v.accessNotes || undefined,
          photoCount: photos.length,
        });
        if (res.ok) {
          setResult(res);
          try {
            localStorage.removeItem(DRAFT_KEY);
          } catch {}
          window.scrollTo({ top: 0 });
        } else {
          showErrors(res.fields);
          const k = Object.keys(res.fields)[0] ?? "";
          if (["service"].includes(k)) setStep(0);
          else if (schemaRef.current && k in schemaRef.current.stepSpace.shape) setStep(1);
        }
      } catch {
        setServerError("We could not send your request. Check your connection and tap the button again. You will not be charged and nothing is duplicated.");
      } finally {
        submitting.current = false;
      }
    });
  }

  function startOver() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setV(empty());
    setPhotos([]);
    setStep(0);
    setErrors({});
    setRestored(false);
  }

  if (result) return <Confirmation result={result} firstName={v.name.split(" ")[0] ?? ""} />;

  const errorEntries = Object.entries(errors);

  return (
    <div className="mx-auto max-w-2xl">
      {/* Progress */}
      <ol className="mb-10 grid grid-cols-3 gap-2" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className="flex flex-col gap-2">
            <span className={cn("h-1 rounded-pill transition-colors duration-[450ms]", i <= step ? "bg-burgundy-700" : "bg-grey-200")} />
            <span className={cn("text-micro font-semibold", i === step ? "text-burgundy-700" : "text-grey-500")}>
              <span className="tabular">{i + 1}.</span> {label}
              {i < step && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        ))}
      </ol>

      {restored && (
        <div role="status" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-card bg-pink-50 px-5 py-4 text-small text-grey-950">
          <span>We kept your answers from last time.</span>
          <button type="button" onClick={startOver} className="min-h-11 font-semibold text-burgundy-700 underline underline-offset-4">
            Start over
          </button>
        </div>
      )}

      {errorEntries.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" aria-labelledby="error-summary-title" className="mb-8 rounded-card border border-danger-700 bg-danger-50 p-5 focus-visible:outline-danger-700">
          <h2 id="error-summary-title" className="font-sans text-base font-semibold text-danger-700">
            {errorEntries.length === 1 ? "One thing needs your attention" : `${errorEntries.length} things need your attention`}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-small text-danger-700">
            {errorEntries.map(([k, msg]) => (
              <li key={k}>
                <a href={`#${firstFieldId[k] ?? k}`} className="underline underline-offset-2">
                  {labels[k] ?? k}: {msg}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 2) void next();
          else void submit();
        }}
      >
        <h2 ref={headingRef} tabIndex={-1} className="mb-8 text-h2 outline-none">
          {step === 0 && (
            <>
              What needs <em className="serif-em">cleaning?</em>
            </>
          )}
          {step === 1 && (
            <>
              Tell us about <em className="serif-em">the space.</em>
            </>
          )}
          {step === 2 && (
            <>
              Where can we <em className="serif-em">reach you?</em>
            </>
          )}
        </h2>

        {step === 0 && (
          <fieldset>
            <legend className="sr-only">Service</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {CLEANING_SERVICES.map((s) => (
                <div key={s.value} id={`service-${s.value}`} tabIndex={-1} className="outline-none">
                  <RadioCard name="service" value={s.value} checked={v.service === s.value} onChange={(x) => set("service", x)} title={s.title} description={s.description} meta="Request a quote" />
                </div>
              ))}
            </div>
            {errors.service && <p className="mt-3 text-small text-danger-700">{errors.service}</p>}
            <p className="mt-4 text-small text-grey-500">Prices are quoted after we see your details. Most quotes go out the same working day.</p>
          </fieldset>
        )}

        {step === 1 && (
          <div className="grid gap-6 sm:grid-cols-2">
            <Field id="propertyType" label="Property type" error={errors.propertyType}>
              <Select
                id="propertyType"
                placeholder="Choose one"
                value={v.propertyType}
                onChange={(x) => set("propertyType", x)}
                options={PROPERTY_TYPES.map((p) => ({ value: p, label: p }))}
                aria-invalid={!!errors.propertyType || undefined}
                aria-describedby={errors.propertyType ? "propertyType-error" : undefined}
              />
            </Field>
            <Field id="rooms" label="Number of rooms" hint="Count bedrooms, living areas, offices and kitchens." error={errors.rooms}>
              <Input id="rooms" inputMode="numeric" pattern="[0-9]*" value={v.rooms} onChange={(e) => set("rooms", e.target.value.replace(/\D/g, ""))} aria-invalid={!!errors.rooms || undefined} aria-describedby={errors.rooms ? "rooms-error" : "rooms-hint"} />
            </Field>
            <Field id="preferredDate" label="Preferred date" error={errors.preferredDate}>
              <DatePicker id="preferredDate" min={minDate} value={v.preferredDate} onChange={(d) => set("preferredDate", d)} aria-invalid={!!errors.preferredDate || undefined} aria-describedby={errors.preferredDate ? "preferredDate-error" : undefined} />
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
              <Select
                id="area"
                placeholder="Choose your area"
                value={v.area}
                onChange={(x) => set("area", x)}
                options={SERVICE_AREAS.map((x) => ({ value: x, label: x }))}
                aria-invalid={!!errors.area || undefined}
                aria-describedby={errors.area ? "area-error" : v.area === AREA_OTHER ? "area-hint" : undefined}
              />
            </Field>
            <Field id="address" label="Street address" error={errors.address} className="sm:col-span-2">
              <Input id="address" autoComplete="street-address" value={v.address} onChange={(e) => set("address", e.target.value)} aria-invalid={!!errors.address || undefined} aria-describedby={errors.address ? "address-error" : undefined} />
            </Field>
            <Field id="landmark" label="Nearest landmark" hint="For example: opposite the filling station on Marian Road." error={errors.landmark} className="sm:col-span-2">
              <Input id="landmark" value={v.landmark} onChange={(e) => set("landmark", e.target.value)} aria-invalid={!!errors.landmark || undefined} aria-describedby={errors.landmark ? "landmark-error" : "landmark-hint"} />
            </Field>
            <Field id="accessNotes" label="Access notes" optional hint="Gate codes, parking, pets, anything the team should know." error={errors.accessNotes} className="sm:col-span-2">
              <Textarea id="accessNotes" value={v.accessNotes} onChange={(e) => set("accessNotes", e.target.value)} aria-describedby={errors.accessNotes ? "accessNotes-error" : "accessNotes-hint"} />
            </Field>
            <Field id="photos" label="Photos of the space" optional hint={photos.length ? `${photos.length} of 6 photos chosen.` : "Up to 6 photos help us quote accurately. JPG, PNG or WEBP, up to 8 MB each."} className="sm:col-span-2">
              <input
                id="photos"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                aria-describedby="photos-hint"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? [])
                    .filter((f) => f.size <= 8 * 1024 * 1024)
                    .slice(0, 6);
                  setPhotos(files);
                }}
                className="block w-full rounded-input bg-grey-100 p-3 text-small text-grey-700 file:mr-4 file:min-h-11 file:cursor-pointer file:rounded-input file:border-0 file:bg-white file:px-4 file:font-semibold file:text-burgundy-700"
              />
            </Field>
          </div>
        )}

        {step === 2 && (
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
              <Checkbox
                id="consent"
                checked={v.consent}
                onChange={(c) => set("consent", c)}
                aria-invalid={!!errors.consent || undefined}
                aria-describedby={errors.consent ? "consent-error" : undefined}
                className="rounded-card border border-grey-200 p-4 transition-colors duration-[200ms] has-[:checked]:border-burgundy-700 has-[:checked]:bg-pink-50"
              >
                <span className="text-small text-grey-700">
                  Contact me about this cleaning request by phone, WhatsApp or email. We use your details only for this request.
                </span>
              </Checkbox>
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
        )}

        {serverError && (
          <p role="alert" className="mt-6 rounded-card bg-danger-50 p-4 text-small text-danger-700">
            {serverError}
          </p>
        )}

        <div className="mt-10 flex flex-col-reverse gap-3 border-t hairline pt-8 sm:flex-row sm:justify-between">
          {step > 0 ? (
            <Button type="button" variant="ghost" size="lg" onClick={back} disabled={pending}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {step < 2 ? (
            <Button type="submit" size="lg" arrow>
              Continue
            </Button>
          ) : (
            <Button type="submit" size="lg" loading={pending} loadingLabel="Sending your request" arrow>
              Request my clean
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

function Confirmation({ result, firstName }: { result: Extract<CleaningResult, { ok: true }>; firstName: string }) {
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
          <DemoLabel className="ml-auto" />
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
          <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg")}>
            Message us on WhatsApp
          </a>
          <ButtonLink href={result.statusPath} variant="secondary" size="lg">
            Track my request
          </ButtonLink>
        </div>
        <p className="mt-6 text-small text-grey-700">
          Save your reference. Your tracking link works for 90 days. <Link href="/" className="font-semibold text-burgundy-700 underline underline-offset-4">Back to home</Link>
        </p>
      </div>
    </div>
  );
}
