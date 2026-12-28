"use client";

import Link from "@/components/ui/link";
import { useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { track } from "@/lib/analytics";

type ErrorBody = { error?: { message?: string; fields?: Record<string, string> } };
const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

/** One submit helper: multipart or JSON with a stable Idempotency-Key per attempt. */
function useSubmit<T>(url: string, json: boolean, onDone?: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<T | null>(null);
  const key = useRef<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setFields({});
    key.current ??= crypto.randomUUID();
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch(url, {
        method: "POST",
        body: json ? JSON.stringify(Object.fromEntries(form)) : form,
        headers: { "Idempotency-Key": key.current, ...(json ? { "content-type": "application/json" } : {}) },
      });
      if (res.ok) { onDone?.(); setDone((await res.json()) as T); return; }
      const body = (await res.json().catch(() => ({}))) as ErrorBody;
      setError(body.error?.message ?? "We could not send this. Try again in a minute.");
      setFields(body.error?.fields ?? {});
      if (res.status !== 409) key.current = null;
    } catch {
      setError("You seem to be offline. Check your connection and send again.");
    } finally {
      setPending(false);
    }
  }
  return { pending, error, fields, done, submit };
}

/** REC-101..105: apply with a CV. */
export function ApplyForm({ vacancyId, title, slug }: { vacancyId: string; title: string; slug?: string }) {
  const { pending, error, fields: f, done, submit } = useSubmit<{ reference: string; demo: boolean }>("/api/jobs/apply", false, () => {
    void track("form_submitted", { form_id: "job_application", unit: "recruitment" });
    void track("application_submitted", { vacancy_slug: slug ?? vacancyId });
  });
  if (done) {
    return (
      <div role="status" className="rounded-media bg-porcelain p-8">
        <p className="eyebrow text-grey-500">Application sent</p>
        <h2 className="mt-3 font-display text-[2rem] leading-tight">Thank you. We have it.</h2>
        <p className="mt-3 text-grey-700">Your reference is <strong className="tabular">{done.reference}</strong>. A recruiter reads every application for {title}. Sign in with the same email to follow each step.</p>
        {done.demo && <p className="mt-3 text-small text-grey-500">Demo content: nothing was stored.</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account" className={buttonClass("primary", "md")}>Follow my application</Link>
          <Link href="/jobs" className={buttonClass("secondary", "md")}>See other roles</Link>
        </div>
      </div>
    );
  }
  return (
    <form onSubmit={submit} data-track-form="job_application" data-unit="recruitment" className="flex flex-col gap-5" noValidate encType="multipart/form-data">
      <input type="hidden" name="vacancyId" value={vacancyId} />
      {error && <p role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">{error}</p>}
      <Field id="fullName" label="Full name" error={f.fullName}>
        <Input id="fullName" name="fullName" autoComplete="name" maxLength={120} {...err("fullName", f.fullName)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="email" label="Email" error={f.email}>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={200} {...err("email", f.email)} />
        </Field>
        <Field id="phone" label="Phone" optional error={f.phone}>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={20} {...err("phone", f.phone)} />
        </Field>
      </div>
      <Field id="location" label="Where you live" optional>
        <Input id="location" name="location" autoComplete="address-level2" maxLength={120} placeholder="Calabar" />
      </Field>
      <Field id="cv" label="Your CV" hint="PDF or Word (.docx), up to 5 MB." error={f.cv}>
        <Input id="cv" name="cv" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="py-3 file:mr-3 file:rounded-pill file:border-0 file:bg-white file:px-3 file:py-1.5 file:font-semibold" {...err("cv", f.cv)} />
      </Field>
      <Field id="coverNote" label="Why this role" optional hint="A few lines is plenty." error={f.coverNote}>
        <Textarea id="coverNote" name="coverNote" rows={4} maxLength={3000} />
      </Field>
      <label className="flex items-start gap-3 text-small text-grey-700">
        <input type="checkbox" name="consent" value="yes" className="mt-1 size-5 accent-burgundy-700" aria-describedby={f.consent ? "consent-error" : undefined} />
        <span>We keep your details and CV privately for this application and future matches for up to 24 months. An employer sees them only if a recruiter shares them for a role. You can ask us to delete them at any time.</span>
      </label>
      {f.consent && <p id="consent-error" className="-mt-3 text-small text-danger-700">{f.consent}</p>}
      <Button type="submit" size="lg" loading={pending} loadingLabel="Sending" className="self-start">Send my application</Button>
    </form>
  );
}

/** REC-001: employer sign-up. */
export function EmployerForm() {
  const { pending, error, fields: f, done, submit } = useSubmit<{ ok: true; demo: boolean }>("/api/jobs/employers", true, () => {
    void track("form_submitted", { form_id: "employer_request", unit: "recruitment" });
  });
  if (done) {
    return (
      <div role="status" className="rounded-media bg-porcelain p-8">
        <h2 className="font-display text-[2rem] leading-tight">Thank you. We will be in touch.</h2>
        <p className="mt-3 text-grey-700">We check every employer before their roles go live, usually within 2 working days. Watch your inbox.</p>
        {done.demo && <p className="mt-3 text-small text-grey-500">Demo content: nothing was stored.</p>}
      </div>
    );
  }
  return (
    <form onSubmit={submit} data-track-form="employer_request" data-unit="recruitment" className="flex flex-col gap-5" noValidate>
      {error && <p role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">{error}</p>}
      <Field id="organisation" label="Organisation" error={f.organisation}>
        <Input id="organisation" name="organisation" autoComplete="organization" maxLength={160} {...err("organisation", f.organisation)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="contactName" label="Your name" error={f.contactName}>
          <Input id="contactName" name="contactName" autoComplete="name" maxLength={120} {...err("contactName", f.contactName)} />
        </Field>
        <Field id="emp-email" label="Work email" error={f.email}>
          <Input id="emp-email" name="email" type="email" autoComplete="email" maxLength={200} {...err("emp-email", f.email)} />
        </Field>
        <Field id="emp-phone" label="Phone" optional error={f.phone}>
          <Input id="emp-phone" name="phone" type="tel" autoComplete="tel" maxLength={20} {...err("emp-phone", f.phone)} />
        </Field>
        <Field id="industry" label="Industry" optional>
          <Input id="industry" name="industry" maxLength={80} placeholder="Retail" />
        </Field>
        <Field id="emp-location" label="Location" optional>
          <Input id="emp-location" name="location" maxLength={120} placeholder="Calabar" />
        </Field>
        <Field id="cacNumber" label="CAC number" optional error={f.cacNumber}>
          <Input id="cacNumber" name="cacNumber" maxLength={20} {...err("cacNumber", f.cacNumber)} />
        </Field>
      </div>
      <Button type="submit" size="lg" loading={pending} loadingLabel="Sending" className="self-start">Register as an employer</Button>
    </form>
  );
}
