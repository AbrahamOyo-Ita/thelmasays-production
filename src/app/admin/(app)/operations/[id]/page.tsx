import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getBookingDetail } from "@/domain/ops/bookings";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";
import { AssignCleanerForm, ChangeDecisionForm, CompleteJobForm, RemoveCleanerForm, ResolveDisputeForm, ScheduleForm, StartJobForm } from "@/components/admin/cleaning/booking-forms";

export const metadata: Metadata = { title: "Booking detail" };
export const dynamic = "force-dynamic";
export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || session.mode !== "live") notFound();
  const data = await getBookingDetail(session.actor, id);
  if (!data) notFound();
  const { booking: b } = data;
  const date = (d: Date | null) => d ? new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }) : "Not set";
  return <div className="pt-3 pb-6 md:pt-5"><Link href="/admin/operations" className="text-small font-semibold text-burgundy-700">← Operations</Link>
    <header className="mt-4"><h1 className="font-display text-[1.75rem] md:text-[2rem]">{b.reference}</h1><p className="mt-1 text-small text-grey-700">{b.customer_name} · {b.service_key.replaceAll("_", " ")}</p>
      <div className="mt-3 flex gap-2"><StatusBadge status="info">{b.status.replaceAll("_", " ")}</StatusBadge><StatusBadge status="neutral">{(b.payment_status ?? "unpaid").replaceAll("_", " ")}</StatusBadge></div></header>
    <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]"><div className="grid gap-5">
      <Panel><PanelTitle>Schedule and team</PanelTitle><p className="mt-3 text-small">{date(b.scheduled_start_at)} – {date(b.scheduled_end_at)}</p>
        {!["cancelled", "completed", "disputed"].includes(b.status) && <ScheduleForm id={id} />}
        <ul className="mt-4 grid gap-2 text-small">{data.assignments.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 font-semibold"><span>{a.staff_name} · {date(a.starts_at)}</span>
          {["confirmed", "assigned"].includes(b.status) && <RemoveCleanerForm id={id} assignmentId={a.id} name={a.staff_name} />}</li>)}{data.assignments.length === 0 && <li className="text-grey-500">No team member assigned.</li>}</ul>
        {["confirmed", "assigned"].includes(b.status) && <AssignCleanerForm id={id} staff={data.availableStaff} keyValue={randomUUID()} />}
      </Panel>
      {data.pendingChanges.length > 0 && <Panel><PanelTitle>Guest requests</PanelTitle><div className="mt-4 grid gap-3">{data.pendingChanges.map((r) => <ChangeDecisionForm key={r.id} id={id} requestId={r.id} kind={r.kind} reason={r.reason} />)}</div></Panel>}
      {b.status === "assigned" && data.assignments.length > 0 && <Panel><PanelTitle>Job actions</PanelTitle><div className="mt-4"><StartJobForm id={id} /></div></Panel>}
      {b.status === "in_progress" && <Panel><PanelTitle>Complete job</PanelTitle><div className="mt-4"><CompleteJobForm id={id} manager /></div></Panel>}
      {b.status === "disputed" && <Panel><PanelTitle>Resolve dispute</PanelTitle><div className="mt-4"><ResolveDisputeForm id={id} /></div></Panel>}
      <Panel><PanelTitle>History</PanelTitle><ol className="mt-4 grid gap-3 text-small">{data.history.map((h, i) => <li key={i}><strong>{h.to_status.replaceAll("_", " ")}</strong> · {date(h.created_at)}{h.reason && <p className="text-grey-700">{h.reason}</p>}</li>)}</ol></Panel>
    </div><aside className="grid content-start gap-5"><Panel><PanelTitle>Job details</PanelTitle><dl className="mt-4 grid gap-3 text-small"><div><dt className="text-grey-500">Address</dt><dd>{b.address ?? "Not given"}</dd></div><div><dt className="text-grey-500">Landmark</dt><dd>{b.landmark ?? "Not given"}</dd></div><div><dt className="text-grey-500">Access notes</dt><dd>{b.access_notes ?? "Not given"}</dd></div><div><dt className="text-grey-500">Total</dt><dd>{b.total_kobo ? formatNaira(BigInt(b.total_kobo)) : "Awaiting quote"}</dd></div><div><dt className="text-grey-500">Deposit</dt><dd>{b.deposit_kobo ? formatNaira(BigInt(b.deposit_kobo)) : "Not set"}</dd></div></dl></Panel></aside></div>
  </div>;
}
