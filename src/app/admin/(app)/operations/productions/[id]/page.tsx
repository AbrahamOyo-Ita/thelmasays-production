import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getProductionProject } from "@/domain/ops/production-projects";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";
import { MilestoneForm, CompleteProjectForm, PortfolioForms } from "@/components/admin/production-project-forms";

export const metadata: Metadata = { title: "Production project" };
export const dynamic = "force-dynamic";

export default async function ProductionProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = session.mode === "live" ? await getProductionProject(session.actor, id) : null;
  if (session.mode === "live" && !data) notFound();
  const p = data?.project;
  return <div className="pt-3 pb-6 md:pt-5">
    <Link href="/admin/operations/productions" className="text-small font-semibold text-burgundy-700">← Productions</Link>
    <div className="mt-4 flex items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">{p?.reference ?? "Production project"}</h1>{!p && <DemoLabel />}</div>
    <p className="mt-1 text-small text-grey-500">Brief, milestones and publication approval.</p>
    {!data ? <Panel className="mt-6"><PanelTitle>Project</PanelTitle><p className="mt-3 text-small text-grey-700">Projects appear here after a production enquiry is Won.</p></Panel> :
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-5">
          <Panel><PanelTitle>Project status</PanelTitle><div className="mt-4 flex items-center gap-3">
            <StatusBadge status={p?.status === "completed" ? "success" : p?.status === "cancelled" ? "danger" : "info"}>{p?.status ?? "Unknown"}</StatusBadge>
            {data.canManage && <Link href={`/admin/operations/quotes/${p?.enquiry_id}`} className="text-small font-semibold text-burgundy-700 underline">Open quote</Link>}
          </div>{data.canManage && p?.status === "active" && <CompleteProjectForm projectId={id} />}</Panel>
          <Panel><PanelTitle sub="Each invoice has its own Lagos due date. Amounts cannot exceed the accepted quote.">Milestone invoices</PanelTitle>
            {data.milestones.length ? <ul className="mt-4 divide-y divide-grey-200">{data.milestones.map((m) => <li key={m.id} className="flex flex-wrap justify-between gap-2 py-3 text-small">
              <span className="font-semibold">{m.name}</span><span>{formatNaira(BigInt(m.amount_kobo))} · Due {m.due_date.toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" })}</span>
            </li>)}</ul> : <p className="mt-4 text-small text-grey-700">No milestone invoices yet.</p>}
            {data.canInvoice && p?.status === "active" && <MilestoneForm projectId={id} keyValue={randomUUID()} />}
          </Panel>
          {data.canPublish && <Panel><PanelTitle sub="Client consent and approved copy are required before publishing.">Portfolio</PanelTitle>
            {p?.published_at && <p className="mt-3 text-small text-success-700">Published</p>}
            <PortfolioForms projectId={id} title={p?.portfolio_title ?? null} summary={p?.portfolio_summary ?? null}
              consentSource={p?.consent_source ?? null} canPublish={p?.status === "completed" && Boolean(p?.consent_at && p?.portfolio_title && p?.portfolio_summary)} />
          </Panel>}
        </div>
        <aside className="grid content-start gap-5">
          {data.brief && <Panel><PanelTitle>Brief</PanelTitle><dl className="mt-4 space-y-3 text-small">
            <div><dt className="text-grey-500">Service</dt><dd className="font-semibold">{data.brief.service_key.replaceAll("_", " ")}</dd></div>
            <div><dt className="text-grey-500">Summary</dt><dd>{data.brief.summary}</dd></div>
            <div><dt className="text-grey-500">Deliverables</dt><dd>{data.brief.deliverables}</dd></div>
            <div><dt className="text-grey-500">Deadline</dt><dd>{data.brief.deadline.toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" })}</dd></div>
            <div><dt className="text-grey-500">Budget range</dt><dd>{data.brief.budget_range}</dd></div>
          </dl></Panel>}
          {data.files.length > 0 && <Panel><PanelTitle>Reference files</PanelTitle><ul className="mt-3 space-y-2 text-small">
            {data.files.map((file) => <li key={file.id}><a href={`/api/admin/productions/files/${file.id}`}
              target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy-700 underline">{file.filename}</a></li>)}
          </ul></Panel>}
        </aside>
      </div>}
  </div>;
}
