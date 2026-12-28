"use client";

import { lazy, Suspense, useEffect, useRef, useState, useTransition } from "react";
import { CLEANING_SERVICES, SERVICE_AREAS } from "@/domain/ops/cleaning-options";
import { submitCleaningRequest, type CleaningResult } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { RadioCard } from "@/components/ui/radio-card";
import { cn } from "@/lib/cn";
import { track } from "@/lib/analytics";

// Steps 2 and 3 and the confirmation load with the schema, once the customer starts on step 1 (D-075).
const loadSteps = () => import("./cleaning-request-steps");
const SpaceStep = lazy(() => loadSteps().then((m) => ({ default: m.SpaceStep })));
const ContactStep = lazy(() => loadSteps().then((m) => ({ default: m.ContactStep })));
const Confirmation = lazy(() => loadSteps().then((m) => ({ default: m.Confirmation })));

function StepLoading() {
  return <div className="min-h-64 animate-pulse rounded-card bg-grey-100" role="status" aria-label="Loading the next step" />;
}

const DRAFT_KEY = "ts.cc-request.draft.v1";
const STEPS = ["Service", "Your space", "Contact"] as const;

export type Values = {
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

export type StepProps = {
  v: Values;
  set: <K extends keyof Values>(k: K, val: Values[K]) => void;
  errors: Record<string, string>;
  minDate: string;
  areas: readonly string[];
  demoAreas: boolean;
};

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

/**
 * CLN-001 request form. Server-rendered, so step 1 is on screen at first paint; a saved draft is restored right
 * after hydration (the server cannot read local storage), with a note and a way to start over.
 */
export function CleaningRequestForm({ areas = SERVICE_AREAS, demoAreas = true }: { areas?: readonly string[]; demoAreas?: boolean }) {
  const [step, setStep] = useState(0);
  const [v, setV] = useState<Values>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [restored, setRestored] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [minDate] = useState(tomorrowInLagos);
  const [result, setResult] = useState<Extract<CleaningResult, { ok: true }> | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Focus moves after React commits the new step or error summary (a next-frame focus raced the render under load).
  const [focusTarget, setFocusTarget] = useState<{ target: "summary" | "heading" | null; n: number }>({ target: null, n: 0 });
  useEffect(() => {
    if (focusTarget.target === "summary") summaryRef.current?.focus();
    if (focusTarget.target === "heading") headingRef.current?.focus();
  }, [focusTarget]);
  // CLN-001: restore the saved draft once, after hydration.
  useEffect(() => {
    const draft = loadDraft();
    if (draft) {
      // Local storage exists only in the browser, so the saved draft can only be read after hydration: one extra render.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setV(draft.values);
      setStep(draft.step);
      setRestored(true);
    }
    setHydrated(true);
  }, []);
  // CLN-001: keep the draft in local storage as the customer types (never before the saved one is read back).
  useEffect(() => {
    if (!hydrated || result) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ values: v, step }));
    } catch {}
  }, [v, step, result, hydrated]);

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    if (errors[k]) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => key !== k)));
  };

  // The Zod schema (about 90 KB) loads once the customer starts on the form (first focus, tap or key), not with the
  // page: visitors who only read never download it, and it is ready long before the first "Continue" (D-075).
  const schemaRef = useRef<typeof import("@/domain/ops/cleaning-request") | null>(null);
  async function loadSchema() {
    schemaRef.current ??= await import("@/domain/ops/cleaning-request");
    return schemaRef.current;
  }
  const warmSchema = () => {
    if (schemaRef.current) return;
    void loadSchema().catch(() => {});
    void loadSteps().catch(() => {});
  };

  async function validate(s: number): Promise<Record<string, string>> {
    const mod = await loadSchema();
    const schema = [mod.stepService, mod.stepSpace, mod.stepContact][s]!;
    const payload = { ...v, photoCount: 0, email: v.email || undefined, accessNotes: v.accessNotes || undefined };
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
    setFocusTarget((f) => ({ target: "summary", n: f.n + 1 }));
  }

  async function next() {
    // The next step's code is usually loaded already (first touch); waiting here avoids a placeholder flash.
    const [errs] = await Promise.all([validate(step), loadSteps().catch(() => null)]);
    if (Object.keys(errs).length) return showErrors(errs);
    setErrors({});
    void track("form_step_completed", { form_id: "cleaning_request", step: step + 1 });
    setStep((s) => s + 1);
    setFocusTarget((f) => ({ target: "heading", n: f.n + 1 }));
  }

  function back() {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
    setFocusTarget((f) => ({ target: "heading", n: f.n + 1 }));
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
          photoCount: 0,
        });
        if (res.ok) {
          await loadSteps().catch(() => null);
          void track("form_submitted", { form_id: "cleaning_request", unit: "crystal_clean" });
          setResult(res);
          try {
            localStorage.removeItem(DRAFT_KEY);
          } catch {}
          window.scrollTo({ top: 0 });
        } else {
          if (res.code === "SERVICE_UNAVAILABLE") {
            setServerError(res.message);
            return;
          }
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
    setStep(0);
    setErrors({});
    setRestored(false);
  }

  if (result) {
    return (
      <Suspense fallback={<StepLoading />}>
        <Confirmation result={result} firstName={v.name.split(" ")[0] ?? ""} />
      </Suspense>
    );
  }

  const stepProps: StepProps = { v, set, errors, minDate, areas, demoAreas };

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
          <button type="button" onClick={startOver} className="link-soft">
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
                <a href={`#${firstFieldId[k] ?? k}`} className="inline-link text-danger-700">
                  {labels[k] ?? k}: {msg}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        noValidate
        data-track-form="cleaning_request"
        data-unit="crystal_clean"
        onFocus={warmSchema}
        onPointerDown={warmSchema}
        onKeyDown={warmSchema}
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
          <Suspense fallback={<StepLoading />}>
            <SpaceStep {...stepProps} />
          </Suspense>
        )}

        {step === 2 && (
          <Suspense fallback={<StepLoading />}>
            <ContactStep {...stepProps} />
          </Suspense>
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
