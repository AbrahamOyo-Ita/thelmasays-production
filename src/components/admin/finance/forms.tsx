"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { approveTransferAction, payLinkAction, rejectTransferAction, saveBankAccountAction, type FinanceState } from "@/app/admin/(app)/finance/actions";
import { formatNaira, parseNairaInput } from "@/lib/money";
import { cn } from "@/lib/cn";

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

function Result({ state }: { state: FinanceState }) {
  if (!state) return null;
  return (
    <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>
      {state.message}
    </p>
  );
}

/** Two steps: type what the bank app shows, then confirm the exact figure before anything is recorded. */
export function ApproveForm({ id, today, claimed }: { id: string; today: string; claimed: string | null }) {
  const [state, action, pending] = useActionState<FinanceState, FormData>(approveTransferAction, null);
  const [amount, setAmount] = useState("");
  const [confirming, setConfirming] = useState(false);
  const kobo = parseNairaInput(amount);
  const f = state?.fields ?? {};
  if (state?.ok) return <Result state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field id="amount" label="Amount that reached the account" hint={claimed ? `The customer says ${formatNaira(BigInt(claimed))}. Type what your bank app shows.` : "Type what your bank app shows."} error={f.amount}>
        <Input id="amount" name="amount" inputMode="decimal" autoComplete="off" placeholder="60,000" value={amount} onChange={(e) => { setAmount(e.target.value); setConfirming(false); }} {...err("amount", f.amount)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="receivedOn" label="Date it arrived" error={f.receivedOn}>
          <Input id="receivedOn" name="receivedOn" type="date" max={today} defaultValue={today} {...err("receivedOn", f.receivedOn)} />
        </Field>
        <Field id="bankReference" label="Bank reference" optional>
          <Input id="bankReference" name="bankReference" autoComplete="off" maxLength={120} />
        </Field>
      </div>
      <Field id="note" label="Note for the record" optional>
        <Textarea id="note" name="note" rows={2} maxLength={500} />
      </Field>
      {state && !state.ok && <Result state={state} />}
      {confirming && kobo ? (
        <div className="rounded-card bg-pink-50 p-4">
          <p className="text-small text-grey-950">
            Record <span className="tabular font-semibold">{formatNaira(kobo)}</span> as received? It counts in every report from now on.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" loading={pending}>
              Confirm {formatNaira(kobo)} received
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
              Change amount
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" className="self-start" disabled={!kobo} onClick={() => setConfirming(true)}>
          {kobo ? `Approve ${formatNaira(kobo)}` : "Approve payment"}
        </Button>
      )}
    </form>
  );
}

export function RejectForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FinanceState, FormData>(rejectTransferAction, null);
  if (state?.ok) return <Result state={state} />;
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field id="reason" label="Why you could not confirm it" hint="The customer sees this in their email." error={state?.fields?.reason}>
        <Textarea id="reason" name="reason" rows={2} maxLength={500} placeholder="No transfer of this amount reached our account" {...err("reason", state?.fields?.reason)} />
      </Field>
      {state && !state.ok && !state.fields && <Result state={state} />}
      <Button type="submit" variant="secondary" className="self-start" loading={pending}>
        Not confirmed
      </Button>
    </form>
  );
}

export function PayLinkForm() {
  const [state, action, pending] = useActionState<FinanceState, FormData>(payLinkAction, null);
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field id="number" label="Invoice number" error={state?.fields?.number} className="flex-1">
          <Input id="number" name="number" placeholder="INV-2026-000123" autoComplete="off" className="tabular uppercase" {...err("number", state?.fields?.number)} />
        </Field>
        <Button type="submit" loading={pending} className="sm:mb-0">
          Create pay link
        </Button>
      </div>
      {state?.link && (
        <div className="flex flex-col gap-2 rounded-card bg-pink-50 p-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 truncate text-micro">{state.link}</code>
          <Button type="button" variant="secondary" onClick={() => navigator.clipboard?.writeText(state.link!).then(() => setCopied(true))}>
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
      )}
      {state && !state.fields && <Result state={state} />}
    </form>
  );
}

export function BankAccountForm({ units, canAddShared }: { units: { id: string; name: string }[]; canAddShared: boolean }) {
  const [state, action, pending] = useActionState<FinanceState, FormData>(saveBankAccountAction, null);
  const f = state?.fields ?? {};
  return (
    <form key={state?.ok ? state.at : "form"} action={action} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field id="bank" label="Bank" error={f.bank}>
        <Input id="bank" name="bank" autoComplete="off" {...err("bank", f.bank)} />
      </Field>
      <Field id="acct-number" label="Account number" error={f.number}>
        <Input id="acct-number" name="number" inputMode="numeric" maxLength={10} autoComplete="off" className="tabular" {...err("acct-number", f.number)} />
      </Field>
      <Field id="acct-name" label="Account name" error={f.name} className="sm:col-span-2">
        <Input id="acct-name" name="name" autoComplete="off" {...err("acct-name", f.name)} />
      </Field>
      <Field id="acct-unit" label="Used for" error={f.unit} className="sm:col-span-2">
        <Select id="acct-unit" name="unit" defaultValue={canAddShared ? "all" : (units[0]?.id ?? "")} {...err("acct-unit", f.unit)}>
          {canAddShared && <option value="all">Every business</option>}
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} only
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        {state && <Result state={state} />}
        <Button type="submit" loading={pending} className="self-start">
          Add bank account
        </Button>
      </div>
    </form>
  );
}
