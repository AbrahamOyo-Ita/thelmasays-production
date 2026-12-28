"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { DemoLabel } from "@/components/ui/labels";
import { submitProductionBrief } from "@/app/(public)/work-with-thelma/productions/actions";
import { track } from "@/lib/analytics";

type PendingFile = { file: File; key: string };

export function ProductionBriefForm() {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reference, setReference] = useState("");
  const [token, setToken] = useState("");
  const [demo, setDemo] = useState(false);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [uploaded, setUploaded] = useState(0);
  const [key] = useState(() => crypto.randomUUID());
  const [service, setService] = useState("");
  const [summary, setSummary] = useState("");
  const [deliverables, setDeliverables] = useState("");
  const [deadline, setDeadline] = useState("");
  const [budgetRange, setBudgetRange] = useState("");
  const [referenceLinks, setReferenceLinks] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  async function uploadPending(ref: string, guestToken: string, pending: PendingFile[]) {
    const failed: PendingFile[] = [];
    for (const item of pending) {
      const form = new FormData();
      form.set("reference", ref);
      form.set("token", guestToken);
      form.set("file", item.file);
      const response = await fetch("/api/productions/brief-files", { method: "POST",
        headers: { "idempotency-key": item.key }, body: form }).catch(() => null);
      if (response?.ok) setUploaded((n) => n + 1);
      else failed.push(item);
    }
    setFiles(failed);
    if (failed.length) setMessage("Your brief is in, but some files could not upload. Try those files again.");
    else setMessage("");
  }

  async function submit() {
    if (files.length > 5 || files.some((item) => item.file.size > 10 * 1024 * 1024)) {
      setMessage("Choose up to five files, each under 10 MB.");
      return;
    }
    setBusy(true);
    setMessage("");
    const response = await submitProductionBrief({
      service: service.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""),
      summary, deliverables, deadline, budgetRange,
      referenceLinks: referenceLinks.split(/\n/).map((link) => link.trim()).filter(Boolean),
      name, email, phone: phone || undefined, idempotencyKey: key,
    });
    if (!response.ok) {
      setMessage(response.message);
      setBusy(false);
      return;
    }
    void track("form_submitted", { form_id: "production_brief", unit: "productions" });
    setReference(response.reference);
    setToken(response.token);
    setDemo(response.demo);
    if (files.length) await uploadPending(response.reference, response.token, files);
    setBusy(false);
  }

  if (reference) return <div role="status" className="rounded-card bg-grey-100 p-6">
    {demo && <DemoLabel className="mb-4" />}
    <h2 className="font-display text-h3">Your brief is in</h2>
    <p className="mt-3 text-grey-700">Keep reference <strong>{reference}</strong> for follow-up.</p>
    {uploaded > 0 && <p className="mt-2 text-grey-700">{uploaded} {uploaded === 1 ? "file" : "files"} received.</p>}
    {message && <p role="alert" className="mt-3 text-danger-700">{message}</p>}
    {files.length > 0 && <Button type="button" className="mt-4" loading={busy} onClick={async () => {
      setBusy(true); await uploadPending(reference, token, files); setBusy(false);
    }}>Retry file upload</Button>}
  </div>;

  return <div className="rounded-card bg-white p-6 shadow-[0_8px_32px_rgba(0,0,0,0.04)] md:p-8">
    <p className="eyebrow text-burgundy-700">Step {step} of 2</p>
    <h2 className="mt-2 font-display text-h3">{step === 1 ? "Tell us about the project" : "Your contact and files"}</h2>
    {step === 1 ? <form data-track-form="production_brief" data-unit="productions" className="mt-6 space-y-5" onSubmit={(event) => { event.preventDefault(); void track("form_step_completed", { form_id: "production_brief", step: 1 }); setStep(2); }}>
      <Field id="production-service" label="Service needed"><Input id="production-service" required value={service} onChange={(event) => setService(event.target.value)} /></Field>
      <Field id="production-summary" label="Project summary"><Textarea id="production-summary" required minLength={10} maxLength={5000} value={summary} onChange={(event) => setSummary(event.target.value)} /></Field>
      <Field id="production-deliverables" label="Deliverables"><Textarea id="production-deliverables" required minLength={5} maxLength={5000} value={deliverables} onChange={(event) => setDeliverables(event.target.value)} /></Field>
      <Field id="production-deadline" label="Deadline"><Input id="production-deadline" type="date" required value={deadline} onChange={(event) => setDeadline(event.target.value)} /></Field>
      <Field id="production-budget" label="Budget range"><Input id="production-budget" required value={budgetRange} onChange={(event) => setBudgetRange(event.target.value)} /></Field>
      <Field id="production-links" label="Reference links" hint="One HTTPS link per line, up to five." optional>
        <Textarea id="production-links" value={referenceLinks} onChange={(event) => setReferenceLinks(event.target.value)} /></Field>
      <Button type="submit">Continue</Button>
    </form> : <form data-track-form="production_brief" data-unit="productions" className="mt-6 space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <Field id="production-name" label="Your name"><Input id="production-name" required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field id="production-email" label="Email"><Input id="production-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
      <Field id="production-phone" label="Phone" optional><Input id="production-phone" type="tel" autoComplete="tel" placeholder="+234…" value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
      <Field id="production-files" label="Reference files" optional hint="Up to five PDF, JPG, PNG or WebP files, 10 MB each.">
        <Input id="production-files" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" className="file:rounded-pill"
          onChange={(event) => setFiles(Array.from(event.target.files ?? []).map((file) => ({ file, key: crypto.randomUUID() })))} /></Field>
      <div className="flex flex-wrap gap-3"><Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button>
        <Button type="submit" loading={busy}>Send production brief</Button></div>
    </form>}
    {message && <p role="alert" className="mt-5 text-danger-700">{message}</p>}
  </div>;
}
