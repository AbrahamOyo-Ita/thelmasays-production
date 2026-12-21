import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type ProjectRow = { id: string; enquiry_id: string; reference: string; status: string; business_unit_id: string;
  portfolio_title: string | null; portfolio_summary: string | null; consent_source: string | null;
  consent_at: Date | null; published_at: Date | null; created_at: Date };
export type ProjectDetail = { project: ProjectRow; canInvoice: boolean; canManage: boolean; canPublish: boolean;
  brief: { service_key: string; summary: string; deliverables: string; deadline: Date; budget_range: string; reference_links: string[] } | null;
  files: { id: string; filename: string; content_type: string; size_bytes: number }[];
  milestones: { id: string; name: string; amount_kobo: string; due_date: Date; invoice_id: string }[] };

export async function listProductionProjects(actor: Actor): Promise<ProjectRow[]> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<ProjectRow>(
      `select id,enquiry_id,reference,status::text,business_unit_id,portfolio_title,portfolio_summary,
         consent_source,consent_at,published_at,created_at
       from ops.production_projects order by created_at desc limit 100`);
    return rows;
  });
}

export async function getProductionProject(actor: Actor, id: string): Promise<ProjectDetail | null> {
  return withTx(actor, async (tx) => {
    const projectQuery = await tx.query<ProjectRow>(
      `select id,enquiry_id,reference,status::text,business_unit_id,portfolio_title,portfolio_summary,
         consent_source,consent_at,published_at,created_at
       from ops.production_projects where id=$1`, [id]);
    const project = projectQuery.rows[0];
    if (!project) return null;
    const permissions = await tx.query<{ invoice: boolean; manage: boolean; publish: boolean }>(
      `select core.auth_has_permission('finance.invoice.write',$1) invoice,
        core.auth_has_permission('booking.write',$1) manage,
        core.auth_has_permission('content.write',$1) publish`, [project.business_unit_id]);
    const briefQuery = await tx.query<NonNullable<ProjectDetail["brief"]>>(
      `select b.service_key,b.summary,b.deliverables,b.deadline,b.budget_range,b.reference_links
       from ops.production_briefs b join ops.production_projects p on p.enquiry_id=b.enquiry_id where p.id=$1`, [id]);
    const files = await tx.query<ProjectDetail["files"][number]>(
      `select f.id,f.filename,f.content_type,f.size_bytes from ops.production_brief_files f
       join ops.production_projects p on p.enquiry_id=f.enquiry_id where p.id=$1 order by f.created_at`, [id]);
    const milestones = await tx.query<ProjectDetail["milestones"][number]>(
      `select id,name,amount_kobo,due_date,invoice_id from ops.production_milestones
       where project_id=$1 order by due_date,id`, [id]);
    return { project, canInvoice: permissions.rows[0]?.invoice ?? false,
      canManage: permissions.rows[0]?.manage ?? false, canPublish: permissions.rows[0]?.publish ?? false,
      brief: briefQuery.rows[0] ?? null, files: files.rows, milestones: milestones.rows };
  });
}

export async function listProductionBriefFiles(actor: Actor, enquiryId: string): Promise<ProjectDetail["files"]> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<ProjectDetail["files"][number]>(
      `select id,filename,content_type,size_bytes from ops.production_brief_files
       where enquiry_id=$1 order by created_at`, [enquiryId]);
    return rows;
  });
}
