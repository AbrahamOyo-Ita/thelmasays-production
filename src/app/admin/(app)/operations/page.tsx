import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getOperationsBoard } from "@/domain/ops/bookings";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";

export const metadata: Metadata = { title: "Operations" };
export const dynamic = "force-dynamic";
const columns = ["submitted", "quoted", "awaiting_payment", "confirmed", "assigned", "in_progress", "completed"];
const label = (s: string) => s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

export default async function OperationsPage() {
  const session = await requireStaff();
  const data = session.mode === "live" ? await getOperationsBoard(session.actor) : null;
  return <div className="pt-3 pb-6 md:pt-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-[1.75rem] md:text-[2rem]">Operations</h1><p className="mt-1 text-small text-grey-700">Crystal Clean bookings and field jobs.</p></div>{!data && <DemoLabel />}
      <div className="flex gap-4"><Link href="/admin/operations/coaching" className="text-small font-semibold text-burgundy-700 underline underline-offset-4">Coaching sessions</Link><Link href="/admin/operations/day" className="text-small font-semibold text-burgundy-700 underline underline-offset-4">Day view</Link>
        <Link href="/admin/operations/productions" className="text-small font-semibold text-burgundy-700 underline underline-offset-4">Productions</Link></div></header>
    {data?.jobs && data.jobs.length > 0 && <Panel className="mt-6"><PanelTitle>Your jobs</PanelTitle><ul className="mt-3 grid gap-2">{data.jobs.map((j) => <li key={j.booking_id}><Link className="font-semibold text-burgundy-700 underline underline-offset-4" href={`/admin/operations/jobs/${j.booking_id}`}>{j.reference} · {j.customer_first_name}</Link></li>)}</ul></Panel>}
    {!data && <Panel className="mt-6"><p className="text-small text-grey-700">Demo preview. Connect the database to see live bookings.</p><div className="mt-4 flex gap-2"><StatusBadge status="info">Confirmed</StatusBadge><StatusBadge status="warning">Partially paid</StatusBadge></div></Panel>}
    <div className="mt-6 grid gap-4 xl:grid-cols-2">{columns.map((status) => <Panel key={status}><PanelTitle>{label(status)}</PanelTitle>
      <ul className="mt-4 grid gap-3">{data?.bookings.filter((b) => b.status === status).map((b) => <li key={b.booking_id} className="rounded-card border border-grey-200 p-3">
        <Link href={`/admin/operations/${b.booking_id}`} className="font-semibold text-burgundy-700 underline underline-offset-4">{b.reference}</Link>
        <p className="mt-1 text-small text-grey-700">{b.customer_name} · {label(b.service_key)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge status="info">{label(b.status)}</StatusBadge><StatusBadge status="neutral">{label(b.payment_status ?? "unpaid")}</StatusBadge>
          {b.total_kobo && <span className="tabular text-small">{formatNaira(BigInt(b.total_kobo))}</span>}</div>
      </li>)}{!data?.bookings.some((b) => b.status === status) && <li className="text-small text-grey-500">No bookings</li>}</ul>
    </Panel>)}</div>
  </div>;
}
