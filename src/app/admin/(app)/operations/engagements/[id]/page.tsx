import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getEngagementDetail } from "@/domain/ops/engagement-admin";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { StatusBadge } from "@/components/ui/labels";
import { DeliveryForm, EngagementPortfolioForm, RunSheetForm } from "@/components/admin/engagement-delivery-forms";

export const metadata: Metadata = { title: "Engagement" };
export const dynamic = "force-dynamic";
const local = (date: Date | null) => date ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(date) : "Not set";
export default async function EngagementPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  if (session.mode !== "live" || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const value = await getEngagementDetail(session.actor,id);
  if (!value) notFound();
  return <div className="pt-3 pb-6 md:pt-5"><Link href="/admin/calendar" className="text-small font-semibold text-burgundy-700">← Calendar</Link>
    <h1 className="mt-4 font-display text-[1.75rem] md:text-[2rem]">{value.reference} · Engagement</h1>
    <p className="mt-1 text-small text-grey-700">{value.customer_name} · {value.event_name}</p>
    <div className="mt-3"><StatusBadge status="info">{value.status.replaceAll("_"," ")}</StatusBadge></div>
    <div className="mt-6 grid gap-5 lg:grid-cols-2"><Panel><PanelTitle>Event</PanelTitle>
      <dl className="mt-3 grid gap-2 text-small"><div><dt className="text-grey-500">Time</dt><dd>{local(value.scheduled_start_at)}–{local(value.scheduled_end_at)}</dd></div>
        <div><dt className="text-grey-500">Venue</dt><dd>{value.venue}, {value.city}</dd></div></dl>
      {value.canWrite && <DeliveryForm value={value} />}
    </Panel><Panel><PanelTitle>Run sheet</PanelTitle>
      {value.run_sheet_filename && <a href={`/api/admin/engagements/run-sheet/${id}`} target="_blank" rel="noopener noreferrer" className="mt-3 block text-small font-semibold text-burgundy-700 underline">{value.run_sheet_filename}<span className="sr-only"> (opens in a new tab)</span></a>}
      {value.canWrite && <RunSheetForm id={id} requestKey={randomUUID()} />}
    </Panel>{value.canPublish && <Panel className="lg:col-span-2"><PanelTitle sub="Complete the engagement and record organiser consent before publishing.">Portfolio</PanelTitle>
      <EngagementPortfolioForm value={value} /></Panel>}</div>
  </div>;
}
