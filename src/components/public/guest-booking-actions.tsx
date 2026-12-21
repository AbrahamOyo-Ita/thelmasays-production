"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { acceptGuestQuote, openGuestDispute, requestGuestChange, submitGuestReview, type GuestActionState } from "@/app/r/[reference]/actions";

function Fields({ reference, token, keyValue }: { reference: string; token: string; keyValue: string }) {
  return <><input type="hidden" name="reference" value={reference} /><input type="hidden" name="token" value={token} /><input type="hidden" name="key" value={keyValue} /></>;
}
function Message({ value }: { value: GuestActionState }) {
  return value && <p role="status" className={`mt-2 text-small ${value.ok ? "text-success-700" : "text-danger-700"}`}>{value.message}</p>;
}
export function AcceptQuote({ reference, token, keyValue }: { reference: string; token: string; keyValue: string }) {
  const [value, action, pending] = useActionState<GuestActionState, FormData>(acceptGuestQuote, null);
  return <form action={action}><Fields reference={reference} token={token} keyValue={keyValue} /><Button type="submit" loading={pending} disabled={!keyValue}>Accept this quote</Button><Message value={value} /></form>;
}
export function ChangeRequest({ reference, token, kind, keyValue }: { reference: string; token: string; kind: "reschedule" | "cancel"; keyValue: string }) {
  const [value, action, pending] = useActionState<GuestActionState, FormData>(requestGuestChange, null);
  return <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4">
    <Fields reference={reference} token={token} keyValue={keyValue} /><input type="hidden" name="kind" value={kind} />
    {kind === "reschedule" && <div className="grid gap-3 sm:grid-cols-2">
      <Field id="change-start" label="New start"><Input id="change-start" name="start" type="datetime-local" required /></Field>
      <Field id="change-end" label="New end"><Input id="change-end" name="end" type="datetime-local" required /></Field>
    </div>}
    <Field id={`change-reason-${kind}`} label="Reason"><Textarea id={`change-reason-${kind}`} name="reason" required minLength={5} maxLength={500} /></Field>
    <Button type="submit" loading={pending} disabled={!keyValue}>{kind === "cancel" ? "Request cancellation" : "Request a new time"}</Button><Message value={value} />
  </form>;
}
export function GuestReview({ reference, token, keyValue }: { reference: string; token: string; keyValue: string }) {
  const [value, action, pending] = useActionState<GuestActionState, FormData>(submitGuestReview, null);
  return <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4">
    <Fields reference={reference} token={token} keyValue={keyValue} />
    <Field id="review-rating" label="Rating"><Select id="review-rating" name="rating" required defaultValue="">
      <option value="" disabled>Choose a rating</option>{[5,4,3,2,1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}
    </Select></Field>
    <Field id="review-body" label="Your feedback"><Textarea id="review-body" name="body" maxLength={2000} /></Field>
    <Button type="submit" loading={pending} disabled={!keyValue}>Send my review</Button><Message value={value} />
  </form>;
}
export function GuestDispute({ reference, token, keyValue }: { reference: string; token: string; keyValue: string }) {
  const [value, action, pending] = useActionState<GuestActionState, FormData>(openGuestDispute, null);
  return <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4">
    <Fields reference={reference} token={token} keyValue={keyValue} />
    <Field id="dispute-reason" label="What went wrong?"><Textarea id="dispute-reason" name="reason" required minLength={5} maxLength={500} /></Field>
    <Button type="submit" loading={pending} disabled={!keyValue}>Open a dispute</Button><Message value={value} />
  </form>;
}
