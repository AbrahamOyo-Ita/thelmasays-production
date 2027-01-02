"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { registerForTrainingAction } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { RegistrationResult } from "@/domain/ops/training-schema";
import { formatNaira } from "@/lib/money";
import { track } from "@/lib/analytics";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

/** TRN-002: name, email, phone. Paid cohorts go straight to the pay page with the bank details open. */
export function RegisterDialog({ cohortId, title, feeKobo, full, online = false }: { cohortId: string; title: string; feeKobo: string; full: boolean; online?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const router = useRouter();
  const fee = BigInt(feeKobo);
  const fields = result && !result.ok ? result.fields : {};
  const titleId = `reg-${cohortId}`;

  function open() {
    setResult(null);
    setKey(crypto.randomUUID()); // one key per attempt: a double tap registers once
    dialog.current?.showModal();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await registerForTrainingAction({
      cohortId, fullName: String(f.get("fullName") ?? ""), email: String(f.get("email") ?? ""), phone: String(f.get("phone") ?? "") || undefined, idempotencyKey: key,
    }).catch((): RegistrationResult => ({ ok: false, message: "We could not reach the server. Check your connection and try again.", fields: {} }));
    setResult(r);
    if (r.ok) void track("form_submitted", { form_id: "training_registration", unit: "training" });
    if (r.ok && r.payPath) {
      void track("checkout_started", { unit: "training", channel: online ? "card" : "transfer" });
      router.push(`${r.payPath}&open=1`);
      return;
    }
    setBusy(false);
  }

  const cta = full ? "Join the waitlist" : fee === 0n ? "Register free" : `Register and pay ${formatNaira(fee)}`;

  return (
    <>
      <Button size="lg" className="w-full sm:w-auto" variant={full ? "secondary" : "primary"} onClick={open}>
        {cta}
      </Button>
      <dialog ref={dialog} aria-labelledby={titleId} className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-media bg-white p-0 text-grey-950 shadow-overlay backdrop:bg-grey-950/50">
        <div className="p-6 md:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="font-display text-[1.5rem] leading-tight">
              {result?.ok ? (result.status === "waitlisted" ? "You are on the waitlist" : result.status === "confirmed" ? "You are registered" : "Taking you to payment") : title}
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full bg-grey-100 text-grey-700 hover:text-grey-950">
              <span aria-hidden="true">✕</span>
              <span className="sr-only">Close</span>
            </button>
          </div>

          {result?.ok && !result.payPath ? (
            <div role="status" className="mt-4">
              <p className="text-grey-700">
                {result.status === "waitlisted"
                  ? "This cohort is full. We will email you if a seat opens, and hold it for you for 24 hours."
                  : "Your seat is confirmed. Check your email for the details."}
              </p>
              <p className="mt-4 rounded-card bg-porcelain p-4 text-small">
                Reference <span className="tabular font-semibold">{result.reference}</span>
                {result.demo && <span className="text-grey-500"> (demo: nothing was stored)</span>}
              </p>
              <Button size="lg" className="mt-6 w-full" onClick={() => dialog.current?.close()}>Done</Button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate data-track-form="training_registration" data-unit="training" className="mt-4 flex flex-col gap-4">
              <p className="text-small text-grey-700">
                {full
                  ? "This cohort is full. Join the waitlist and we will email you if a seat opens."
                  : fee === 0n
                    ? "Free. Your seat is confirmed straight away."
                    : `We hold your seat for 30 minutes while you pay by ${online ? "card, USSD or bank transfer" : "bank transfer"}.`}
              </p>
              <Field id={`${titleId}-name`} label="Full name" error={fields.fullName}>
                <Input id={`${titleId}-name`} name="fullName" autoComplete="name" required maxLength={120} {...err(`${titleId}-name`, fields.fullName)} />
              </Field>
              <Field id={`${titleId}-email`} label="Email" hint="Your confirmation and pay link go here." error={fields.email}>
                <Input id={`${titleId}-email`} name="email" type="email" autoComplete="email" required {...err(`${titleId}-email`, fields.email)} />
              </Field>
              <Field id={`${titleId}-phone`} label="Phone" optional error={fields.phone}>
                <Input id={`${titleId}-phone`} name="phone" type="tel" autoComplete="tel" inputMode="tel" {...err(`${titleId}-phone`, fields.phone)} />
              </Field>
              {result && !result.ok && (
                <p role="alert" className="rounded-card bg-danger-50 p-3 text-small text-danger-700">{result.message}</p>
              )}
              <Button type="submit" size="lg" loading={busy} loadingLabel="Registering" className="w-full">
                {cta}
              </Button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
