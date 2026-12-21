import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getFieldJob } from "@/domain/ops/bookings";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { StatusBadge } from "@/components/ui/labels";
import { CompleteJobForm, StartJobForm } from "@/components/admin/cleaning/booking-forms";

export const metadata: Metadata = { title: "My job" };
export const dynamic = "force-dynamic";
export default async function FieldJobPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff(); const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || session.mode !== "live") notFound();
  const job = await getFieldJob(session.actor, id); if (!job) notFound();
  const date = (d: Date) => new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });
  const officePhone = process.env.CRYSTAL_CLEAN_OFFICE_PHONE;
  return <div className="pt-3 pb-6 md:pt-5"><Link href="/admin/operations" className="text-small font-semibold text-burgundy-700">← Operations</Link><header className="mt-4"><h1 className="font-display text-[1.75rem] md:text-[2rem]">{job.reference}</h1><div className="mt-2"><StatusBadge status="info">{job.status.replaceAll("_", " ")}</StatusBadge></div></header>
    <Panel className="mt-6"><PanelTitle>Job details</PanelTitle><dl className="mt-4 grid gap-3 text-small"><div><dt className="text-grey-500">Time</dt><dd>{date(job.starts_at)} – {date(job.ends_at)}</dd></div><div><dt className="text-grey-500">Address</dt><dd>{job.address}</dd></div><div><dt className="text-grey-500">Landmark</dt><dd>{job.landmark}</dd></div><div><dt className="text-grey-500">Access notes</dt><dd>{job.access_notes ?? "None"}</dd></div><div><dt className="text-grey-500">Customer</dt><dd>{job.customer_first_name}</dd></div><div><dt className="text-grey-500">Phone</dt><dd>{job.phone_masked ?? "Contact the office to call the customer"}</dd></div></dl>
      <div className="mt-5 flex flex-wrap items-start gap-4">{officePhone && /^\+?[0-9]{8,15}$/.test(officePhone) && <a href={`tel:${officePhone}`} className="inline-flex min-h-11 items-center rounded-pill bg-grey-950 px-5 text-small font-semibold text-white">Call office about customer</a>}
        {job.status === "assigned" && <StartJobForm id={id} />}{job.status === "in_progress" && <CompleteJobForm id={id} />}</div>
    </Panel></div>;
}
