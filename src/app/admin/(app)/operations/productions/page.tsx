import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { listProductionProjects } from "@/domain/ops/production-projects";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";

export const metadata: Metadata = { title: "Productions" };
export const dynamic = "force-dynamic";

export default async function ProductionProjectsPage() {
  const session = await requireStaff();
  const projects = session.mode === "live" ? await listProductionProjects(session.actor) : [];
  return <div className="pt-3 pb-6 md:pt-5">
    <Link href="/admin/operations" className="text-small font-semibold text-burgundy-700">← Operations</Link>
    <div className="mt-4 flex items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">Productions</h1>{session.mode !== "live" && <DemoLabel />}</div>
    <p className="mt-1 text-small text-grey-500">Projects converted from Won production briefs.</p>
    <Panel className="mt-6"><PanelTitle>Projects</PanelTitle>
      {projects.length ? <ul className="mt-4 grid gap-3">{projects.map((project) => <li key={project.id}>
        <Link href={`/admin/operations/productions/${project.id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-grey-200 p-4 hover:bg-grey-100">
          <span className="font-semibold text-burgundy-700">{project.reference}</span>
          <StatusBadge status={project.status === "completed" ? "success" : project.status === "cancelled" ? "danger" : "info"}>
            {project.status}</StatusBadge>
        </Link></li>)}</ul> : <p className="mt-4 text-small text-grey-700">No production projects yet. Mark a production enquiry Won to create one.</p>}
    </Panel>
  </div>;
}
