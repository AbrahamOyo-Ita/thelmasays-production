"use client";

import Link from "@/components/ui/link";
import { useRef, useState, useEffect } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { FormField } from "@/domain/ops/herhaven";
import { track } from "@/lib/analytics";

type Result = { reference: string; demo: boolean };
type ErrorBody = { error?: { message?: string; fields?: Record<string, string> } };

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

/** HHV-002: renders the programme's fixed-type questions. Posts multipart with an Idempotency-Key (one per attempt). */
export function ApplyForm({ cohortId, title, form }: { cohortId: string; title: string; form: FormField[] }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Result | null>(null);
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
      const res = await fetch("/api/herhaven/applications", { method: "POST", body: new FormData(e.currentTarget), headers: { "Idempotency-Key": key.current } });
      if (res.ok) {
        void track("form_submitted", { form_id: "herhaven_application", unit: "herhaven" });
        setDone((await res.json()) as Result);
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
          Your reference is <strong className="tabular">{done.reference}</strong>. We emailed you a copy. A person reads every application and you will hear from us by email, usually within 10 working days.
        </p>
        {done.demo && <p className="mt-3 text-small text-grey-500">Demo content: nothing was stored.</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account/sign-up" className={buttonClass("primary", "md")}>Create an account to follow it</Link>
          <Link href="/herhaven" className={buttonClass("secondary", "md")}>Back to HerHaven</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} data-track-form="herhaven_application" data-unit="herhaven" className="flex flex-col gap-6" noValidate aria-describedby={error ? "apply-error" : undefined}>
      <input type="hidden" name="cohortId" value={cohortId} />
      {error && <p id="apply-error" role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">{error}</p>}
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-2 font-display text-[1.375rem]">About you</legend>
        <Field id="fullName" label="Full name" error={fields.fullName}>
          <Input id="fullName" name="fullName" autoComplete="name" required maxLength={120} {...err("fullName", fields.fullName)} />
        </Field>
        <Field id="email" label="Email" hint="We send your decision here." error={fields.email}>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required {...(fields.email ? err("email", fields.email) : { "aria-describedby": "email-hint" })} />
        </Field>
        <Field id="phone" label="Phone" optional error={fields.phone}>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" {...err("phone", fields.phone)} />
        </Field>
      </fieldset>
      {form.length > 0 && (
        <fieldset className="flex flex-col gap-5 border-t hairline pt-6">
          <legend className="mb-2 font-display text-[1.375rem]">Your application to {title}</legend>
          {form.map((q) => {
            const id = `q-${q.id}`;
            const e = fields[q.id];
            const describe = e ? err(id, e) : q.help ? { "aria-describedby": `${id}-hint` } : {};
            return (
              <Field key={q.id} id={id} label={q.label} optional={!q.required} hint={q.help || undefined} error={e}>
                {q.kind === "long_text" ? (
                  <Textarea id={id} name={`a:${q.id}`} rows={5} maxLength={3000} required={q.required} {...describe} />
                ) : q.kind === "choice" ? (
                  <Select id={id} name={`a:${q.id}`} defaultValue="" required={q.required} {...describe}>
                    <option value="" disabled={q.required}>Choose one</option>
                    {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </Select>
                ) : q.kind === "date" ? (
                  <Input id={id} name={`a:${q.id}`} type="date" required={q.required} {...describe} />
                ) : q.kind === "file" ? (
                  <Input id={id} name={`f:${q.id}`} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required={q.required}
                    className="py-3 file:mr-3 file:rounded-pill file:border-0 file:bg-white file:px-3 file:py-1.5 file:font-semibold" {...describe} />
                ) : (
                  <Input id={id} name={`a:${q.id}`} maxLength={300} required={q.required} {...describe} />
                )}
              </Field>
            );
          })}
        </fieldset>
      )}
      <p className="text-small text-grey-500">
        We use your answers only to decide on this application. Files are stored privately and seen only by the HerHaven team.
      </p>
      <div><Button type="submit" size="lg" loading={pending}>Send my application</Button></div>
    </form>
  );
}
