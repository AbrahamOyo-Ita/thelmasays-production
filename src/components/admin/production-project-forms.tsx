"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { issueProductionMilestone, completeProductionProject, saveProductionPortfolioCopy,
  recordProductionConsent, publishProductionProject, type ProjectActionState } from
  "@/app/admin/(app)/operations/productions/[id]/actions";

function Message({ value }: { value: ProjectActionState }) {
  return value && <p role="status" className={`mt-2 text-small ${value.ok ? "text-success-700" : "text-danger-700"}`}>{value.message}</p>;
}

export function MilestoneForm({ projectId, keyValue }: { projectId: string; keyValue: string }) {
  const [value, action, pending] = useActionState<ProjectActionState, FormData>(issueProductionMilestone, null);
  return <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="projectId" value={projectId} /><input type="hidden" name="key" value={keyValue} />
    <Field id="milestone-name" label="Milestone"><Input id="milestone-name" name="name" minLength={2} maxLength={200} required /></Field>
    <Field id="milestone-amount" label="Amount ₦"><Input id="milestone-amount" name="amount" inputMode="decimal" required /></Field>
    <Field id="milestone-due" label="Due date"><Input id="milestone-due" name="dueDate" type="date" required /></Field>
    <div className="flex items-end"><Button type="submit" loading={pending}>Issue milestone invoice</Button></div>
    <Message value={value} />
  </form>;
}

export function CompleteProjectForm({ projectId }: { projectId: string }) {
  const [value, action, pending] = useActionState<ProjectActionState, FormData>(completeProductionProject, null);
  return <form action={action} className="mt-4"><input type="hidden" name="projectId" value={projectId} />
    <Button type="submit" variant="secondary" loading={pending}>Mark project completed</Button><Message value={value} />
  </form>;
}

export function PortfolioForms({ projectId, title, summary, consentSource, canPublish }: {
  projectId: string; title: string | null; summary: string | null; consentSource: string | null; canPublish: boolean;
}) {
  const [copy, copyAction, copyPending] = useActionState<ProjectActionState, FormData>(saveProductionPortfolioCopy, null);
  const [consent, consentAction, consentPending] = useActionState<ProjectActionState, FormData>(recordProductionConsent, null);
  const [published, publishAction, publishPending] = useActionState<ProjectActionState, FormData>(publishProductionProject, null);
  return <div className="mt-4 space-y-6">
    <form action={copyAction} className="space-y-3"><input type="hidden" name="projectId" value={projectId} />
      <Field id="portfolio-title" label="Approved title"><Input id="portfolio-title" name="title" defaultValue={title ?? ""} required /></Field>
      <Field id="portfolio-summary" label="Approved summary"><Textarea id="portfolio-summary" name="summary" defaultValue={summary ?? ""} required /></Field>
      <Button type="submit" variant="secondary" loading={copyPending}>Save portfolio copy</Button><Message value={copy} />
    </form>
    <form action={consentAction} className="space-y-3"><input type="hidden" name="projectId" value={projectId} />
      <Field id="consent-source" label="Client consent source" hint="For example, the date and location of their written approval.">
        <Input id="consent-source" name="source" defaultValue={consentSource ?? ""} required /></Field>
      <Button type="submit" variant="secondary" loading={consentPending}>Record client consent</Button><Message value={consent} />
    </form>
    <form action={publishAction}><input type="hidden" name="projectId" value={projectId} />
      <Button type="submit" loading={publishPending} disabled={!canPublish}>Publish portfolio item</Button><Message value={published} />
    </form>
  </div>;
}
