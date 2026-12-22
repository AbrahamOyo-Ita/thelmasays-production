import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getOperationsBoard, getBookingDetail } from "@/domain/ops/bookings";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";

export const metadata: Metadata = { title: "Operations day view" };
export const dynamic = "force-dynamic";
export default async function OperationsDayPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const session = await requireStaff();
  const date = (await searchParams).date?.match(/^\d{4}-\d{2}-\d{2}$/)?.[0] ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const board = session.mode === "live" ? await getOperationsBoard(session.actor) : null;
  const scheduled = board?.bookings.filter((b) => b.scheduled_start_at && new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(b.scheduled_start_at)) === date) ?? [];
  const details = session.mode === "live" ? await Promise.all(scheduled.map((b) => getBookingDetail(session.actor, b.booking_id))) : [];
  const groups = new Map<string, { reference: string; id: string; start: Date; status: string }[]>();
  details.forEach((d) => { if (!d) return; for (const a of d.assignments) { const list = groups.get(a.staff_name) ?? []; list.push({ reference: d.booking.reference, id: d.booking.booking_id, start: a.starts_at, status: d.booking.status }); groups.set(a.staff_name, list); } });
  return <div className="pt-3 pb-6 md:pt-5"><Link href="/admin/operations" className="text-small font-semibold text-burgundy-700">← Operations</Link><header className="mt-4 flex items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">Day view</h1>{!board && <DemoLabel />}</header>
    <form className="mt-5"><label htmlFor="day-date" className="text-small font-semibold">Date</label><input id="day-date" type="date" name="date" defaultValue={date} className="ml-3 rounded-card border border-grey-300 p-2"/><button className="ml-2 font-semibold text-burgundy-700" type="submit">Show</button></form>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">{[...groups].map(([staff, jobs]) => <Panel key={staff}><PanelTitle>{staff}</PanelTitle><ul className="mt-3 grid gap-3">{jobs.map((j) => <li key={j.id} className="flex flex-wrap items-center gap-2"><Link href={`/admin/operations/${j.id}`} className="font-semibold text-burgundy-700 underline">{j.reference}</Link><span className="text-small">{new Date(j.start).toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" })}</span><StatusBadge status="info">{j.status.replaceAll("_", " ")}</StatusBadge></li>)}</ul></Panel>)}
    {groups.size === 0 && <Panel><p className="text-small text-grey-700">No team assignments for this date.</p></Panel>}</div>
  </div>;
}
