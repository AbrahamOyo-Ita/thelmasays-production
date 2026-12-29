"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { assignCleaner, completeJob, decideChange, removeCleaner, resolveDispute, scheduleBooking, startJob, type BookingActionState } from "@/app/admin/(app)/operations/actions";

function Message({ value }: { value: BookingActionState }) {
  return value && <p role="status" className={`mt-2 text-small ${value.ok ? "text-success-700" : "text-danger-700"}`}>{value.message}</p>;
}
export function ScheduleForm({ id }: { id: string }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(scheduleBooking, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={id} />
    <Field id="schedule-start" label="Start"><Input id="schedule-start" name="start" type="datetime-local" required /></Field>
    <Field id="schedule-end" label="End"><Input id="schedule-end" name="end" type="datetime-local" required /></Field>
    <div className="sm:col-span-2"><Button type="submit" loading={pending}>Save time</Button><Message value={value} /></div>
  </form>;
}
export function AssignCleanerForm({ id, staff, keyValue }: { id: string; staff: { id: string; full_name: string }[]; keyValue: string }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(assignCleaner, null);
  return <form action={action} className="mt-4 grid gap-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={keyValue} />
    <Field id="assign-staff" label="Team member"><Select id="assign-staff" name="staff" defaultValue="" required>
      <option value="" disabled>Choose someone</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
    </Select></Field>
    <div><Button type="submit" loading={pending} disabled={!keyValue || !staff.length}>Assign team member</Button><Message value={value} /></div>
  </form>;
}
export function RemoveCleanerForm({ id, assignmentId, name }: { id: string; assignmentId: string; name: string }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(removeCleaner, null);
  return <form action={action}><input type="hidden" name="id" value={id} /><input type="hidden" name="assignment" value={assignmentId} />
    <Button type="submit" variant="secondary" loading={pending} aria-label={`Remove ${name} from this booking`}>Remove</Button><Message value={value} /></form>;
}
export function StartJobForm({ id }: { id: string }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(startJob, null);
  return <form action={action}><input type="hidden" name="id" value={id} /><Button type="submit" loading={pending}>Start job</Button><Message value={value} /></form>;
}
export function CompleteJobForm({ id, manager = false }: { id: string; manager?: boolean }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(completeJob, null);
  return <form action={action} className="grid gap-3" encType="multipart/form-data"><input type="hidden" name="id" value={id} />
    {manager ? <><input type="hidden" name="waive" value="true" /><Field id="waiver-reason" label="Photo waiver reason"><Textarea id="waiver-reason" name="reason" required minLength={5} /></Field></> :
      <><input type="hidden" name="waive" value="false" /><Field id="job-photo" label="Completion photo"><Input id="job-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required /></Field>
        <p className="text-small text-grey-500">JPG, PNG or WEBP, up to 5 MB.</p></>}
    <div><Button type="submit" loading={pending}>{manager ? "Complete with waiver" : "Complete job"}</Button><Message value={value} /></div>
  </form>;
}
export function ChangeDecisionForm({ id, requestId, kind, reason }: { id: string; requestId: string; kind: string; reason: string }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(decideChange, null);
  return <form action={action} className="grid gap-3 rounded-card bg-grey-100 p-4">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="requestId" value={requestId} />
    <p className="text-small font-semibold">{kind}: {reason}</p>
    <Field id={`decision-${requestId}`} label="Decision"><Select id={`decision-${requestId}`} name="approve" defaultValue="true"><option value="true">Approve</option><option value="false">Deny</option></Select></Field>
    <Field id={`decision-reason-${requestId}`} label="Note" optional><Textarea id={`decision-reason-${requestId}`} name="reason" maxLength={500} /></Field>
    <div><Button type="submit" loading={pending}>Save decision</Button><Message value={value} /></div>
  </form>;
}
export function ResolveDisputeForm({ id }: { id: string }) {
  const [value, action, pending] = useActionState<BookingActionState, FormData>(resolveDispute, null);
  return <form action={action} className="grid gap-3"><input type="hidden" name="id" value={id} />
    <Field id="resolution" label="Outcome"><Select id="resolution" name="to" defaultValue="completed"><option value="completed">Completed</option><option value="cancelled">Cancelled</option></Select></Field>
    <Field id="resolution-note" label="Resolution note"><Textarea id="resolution-note" name="note" minLength={5} maxLength={500} required /></Field>
    <div><Button type="submit" loading={pending}>Resolve dispute</Button><Message value={value} /></div>
  </form>;
}
