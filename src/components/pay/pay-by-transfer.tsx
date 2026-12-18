"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";

type Account = { bank: string; name: string; number: string };
type Transfer = { reference: string; status: "submitted" | "approved" | "rejected"; submittedAt: string; receivedKobo: string | null; note: string | null };

const STATUS = {
  submitted: { tone: "warning", label: "Checking our bank" },
  approved: { tone: "success", label: "Confirmed" },
  rejected: { tone: "danger", label: "Not confirmed" },
} as const;

function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

/** Large phone photos are shrunk in the browser so uploads stay under 4 MB on slow data. PDFs go as they are. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "application/pdf" || file.size <= 1_500_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.85));
  } catch {
    return file;
  }
}

function Copy({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard?.writeText(value).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
      className="min-h-11 shrink-0 rounded-pill bg-white px-4 text-small font-semibold text-burgundy-700 shadow-panel transition-colors duration-[200ms] hover:bg-pink-50"
    >
      <span aria-hidden="true">{done ? "Copied" : "Copy"}</span>
      <span className="sr-only">{done ? `${label} copied` : `Copy ${label}`}</span>
    </button>
  );
}

export function PayByTransfer({
  number,
  token,
  outstandingKobo,
  accounts,
  transfers,
  autoOpen = false,
}: {
  number: string;
  token: string;
  outstandingKobo: string;
  accounts: Account[];
  transfers: Transfer[];
  /** Open the bank details at once (arriving from a registration or checkout form). */
  autoOpen?: boolean;
}) {
  const due = BigInt(outstandingKobo);
  const plainNaira = `${due / 100n}${due % 100n ? `.${(due % 100n).toString().padStart(2, "0")}` : ""}`;
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<"details" | "upload" | "done">("details");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; fields: Record<string, string> } | null>(null);
  const [done, setDone] = useState<{ reference: string; demo: boolean } | null>(null);
  const router = useRouter();
  const waiting = transfers.some((t) => t.status === "submitted");
  const opened = useRef(false);

  useEffect(() => {
    const d = dialog.current;
    const onClose = () => {
      if (step === "done") router.refresh();
    };
    d?.addEventListener("close", onClose);
    return () => d?.removeEventListener("close", onClose);
  }, [step, router]);

  // Straight from a registration form: show the bank details at once (the user just asked to pay).
  useEffect(() => {
    if (!autoOpen || opened.current || due === 0n || waiting) return;
    opened.current = true;
    queueMicrotask(open);
  });

  function open() {
    setStep("details");
    setError(null);
    setKey(crypto.randomUUID()); // one key per attempt: a double tap sends one receipt
    dialog.current?.showModal();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get("receipt");
    if (!(file instanceof File) || file.size === 0) {
      setError({ message: "Choose a photo or PDF of your receipt.", fields: { receipt: "Choose a photo or PDF of your receipt." } });
      return;
    }
    setBusy(true);
    setError(null);
    form.set("receipt", await shrink(file), file.name);
    form.set("number", number);
    form.set("token", token);
    const res = await fetch("/api/payments/transfers", { method: "POST", body: form, headers: { "Idempotency-Key": key } }).catch(() => null);
    setBusy(false);
    const json = (await res?.json().catch(() => null)) as { reference?: string; demo?: boolean; error?: { message: string; fields?: Record<string, string> } } | null;
    if (!res?.ok || !json?.reference) {
      setError({ message: json?.error?.message ?? "We could not send your receipt. Check your connection and try again.", fields: json?.error?.fields ?? {} });
      return;
    }
    setDone({ reference: json.reference, demo: Boolean(json.demo) });
    setStep("done");
  }

  return (
    <>
      {transfers.length > 0 && (
        <section aria-labelledby="sent-title" className="mt-8">
          <h2 id="sent-title" className="text-small font-semibold text-grey-950">
            Your receipts
          </h2>
          <ul className="mt-3 space-y-2">
            {transfers.map((t) => (
              <li key={t.reference} className="rounded-card bg-porcelain p-4 text-small">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular font-semibold">{t.reference}</span>
                  <StatusBadge status={STATUS[t.status].tone}>{STATUS[t.status].label}</StatusBadge>
                </div>
                {t.status === "approved" && t.receivedKobo && <p className="mt-1 text-grey-700">{formatNaira(BigInt(t.receivedKobo))} received. Thank you.</p>}
                {t.status === "submitted" && <p className="mt-1 text-grey-700">We are checking our bank. We will email you when it is confirmed.</p>}
                {t.status === "rejected" && <p className="mt-1 text-grey-700">{t.note} You can upload a clearer receipt or pay again.</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {due > 0n ? (
        <Button size="lg" className="mt-8 w-full" onClick={open}>
          {waiting ? "Upload another receipt" : `Pay ${formatNaira(due)} by bank transfer`}
        </Button>
      ) : (
        <p className="mt-8 rounded-card bg-success-50 p-4 text-small font-semibold text-success-700">Paid in full. Thank you.</p>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="pay-title"
        className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-media bg-white p-0 text-grey-950 shadow-overlay backdrop:bg-grey-950/50"
      >
        <div className="p-6 md:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 id="pay-title" className="font-display text-[1.5rem] leading-tight">
              {step === "details" ? "Pay by bank transfer" : step === "upload" ? "Upload your receipt" : "Receipt sent"}
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full bg-grey-100 text-grey-700 hover:text-grey-950">
              <span aria-hidden="true">✕</span>
              <span className="sr-only">Close</span>
            </button>
          </div>

          {step === "details" && (
            <>
              <p className="mt-2 text-small text-grey-700">Transfer the exact amount from your bank app, then come back here to upload the receipt.</p>
              <div className="mt-5 flex items-center justify-between gap-3 rounded-card bg-pink-50 p-4">
                <div>
                  <p className="text-micro text-grey-700">Amount</p>
                  <p className="tabular text-[1.75rem] leading-none font-semibold">{formatNaira(due)}</p>
                </div>
                <Copy value={plainNaira} label="amount" />
              </div>
              {accounts.length === 0 ? (
                <p className="mt-4 rounded-card bg-warning-50 p-4 text-small text-warning-700">Our bank details are not set up here yet. Message us on WhatsApp and we will send them.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {accounts.map((a) => (
                    <li key={a.number} className="rounded-card border border-grey-200 p-4">
                      <p className="text-micro text-grey-500">{a.bank}</p>
                      <div className="mt-1 flex items-center justify-between gap-3">
                        <p className="tabular text-[1.375rem] font-semibold tracking-[0.04em]">{a.number}</p>
                        <Copy value={a.number} label="account number" />
                      </div>
                      <p className="mt-1 text-small text-grey-700">{a.name}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex items-center justify-between gap-3 rounded-card bg-porcelain p-4">
                <div>
                  <p className="text-micro text-grey-500">Put this in the narration</p>
                  <p className="tabular font-semibold">{number}</p>
                </div>
                <Copy value={number} label="invoice number" />
              </div>
              <Button size="lg" className="mt-6 w-full" onClick={() => setStep("upload")} disabled={accounts.length === 0}>
                I have sent the money
              </Button>
            </>
          )}

          {step === "upload" && (
            <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
              {error && (
                <p role="alert" className="rounded-card bg-danger-50 p-3 text-small text-danger-700">
                  {error.message}
                </p>
              )}
              <Field id="receipt" label="Receipt or screenshot" hint="JPG, PNG, WebP or PDF, up to 4 MB." error={error?.fields.receipt}>
                <input
                  id="receipt"
                  name="receipt"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  required
                  aria-invalid={error?.fields.receipt ? true : undefined}
                  aria-describedby={error?.fields.receipt ? "receipt-error" : undefined}
                  className="block w-full rounded-input bg-grey-100 p-3 text-small file:mr-3 file:min-h-9 file:rounded-pill file:border-0 file:bg-burgundy-700 file:px-4 file:font-semibold file:text-white"
                />
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field id="claimed" label="Amount you sent" optional error={error?.fields.claimed}>
                  <Input id="claimed" name="claimed" inputMode="decimal" defaultValue={plainNaira} />
                </Field>
                <Field id="paidOn" label="Date you paid" optional error={error?.fields.paidOn}>
                  <Input id="paidOn" name="paidOn" type="date" max={lagosToday()} defaultValue={lagosToday()} />
                </Field>
              </div>
              <Field id="payerName" label="Name on the account you paid from" optional hint="Helps us find your transfer quickly.">
                <Input id="payerName" name="payerName" autoComplete="name" maxLength={120} />
              </Field>
              <div className="mt-2 flex flex-col-reverse gap-2 md:flex-row md:justify-between">
                <Button type="button" variant="ghost" onClick={() => setStep("details")}>
                  Back to bank details
                </Button>
                <Button type="submit" size="lg" loading={busy} loadingLabel="Sending">
                  Send receipt
                </Button>
              </div>
            </form>
          )}

          {step === "done" && done && (
            <div className="mt-4" role="status">
              <p className="text-grey-700">We have your receipt. We will check our bank and confirm, usually within a few working hours. You will get an email when it is confirmed.</p>
              <p className="mt-4 rounded-card bg-porcelain p-4 text-small">
                Your reference <span className="tabular font-semibold">{done.reference}</span>
                {done.demo && <span className="ml-2 text-grey-500">(demo: nothing was stored)</span>}
              </p>
              <Button size="lg" className="mt-6 w-full" onClick={() => dialog.current?.close()}>
                Done
              </Button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
