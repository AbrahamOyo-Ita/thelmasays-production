import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getAdminCalendar } from "@/domain/ops/calendar-admin";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel } from "@/components/ui/labels";
import { BlockForm, DateExceptionForm, WeeklyWindowForm } from "@/components/admin/calendar-forms";
import { CalendarFeedForm } from "@/components/admin/calendar-feed-form";
import { releaseBlock, toggleWeeklyWindow } from "./actions";

export const metadata: Metadata = { title: "Calendar" };
export const dynamic = "force-dynamic";
const dayMs = 86_400_000;
const lagosDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const labelDate = (date: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short" }).format(date);
const labelTime = (date: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }).format(date);
const tone = (kind: string) => kind === "coaching" ? "bg-pink-100 text-burgundy-900" : kind === "speaking" || kind === "compere" ? "bg-amber-100 text-amber-900" : "bg-grey-100 text-grey-950";
const demo = [
  { id: "demo-coaching", kind: "coaching", status: "confirmed", starts_at: new Date("2026-12-21T09:00:00+01:00"), ends_at: new Date("2026-12-21T10:00:00+01:00"), booking_id: null, enquiry_id: null, expires_at: null },
  { id: "demo-block", kind: "personal", status: "confirmed", starts_at: new Date("2026-12-22T13:00:00+01:00"), ends_at: new Date("2026-12-22T14:00:00+01:00"), booking_id: null, enquiry_id: null, expires_at: null },
];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ date?: string; view?: string }> }) {
  const session = await requireStaff();
  const query = await searchParams;
  const view = query.view === "day" ? "day" : "week";
  const today = lagosDate(new Date());
  const date = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) && !Number.isNaN(Date.parse(query.date)) ? query.date : today;
  const anchor = new Date(`${date}T00:00:00+01:00`);
  const day = anchor.getUTCDay();
  const start = view === "week" ? new Date(anchor.getTime() - ((day + 6) % 7) * dayMs) : anchor;
  const end = new Date(start.getTime() + (view === "week" ? 7 : 1) * dayMs);
  const data = session.mode === "live" ? await getAdminCalendar(session.actor, start, end) :
    { reservations: demo, rules: [], exceptions: [], canManage: false, canRotate: false };
  const days = Array.from({ length: view === "week" ? 7 : 1 }, (_, i) => new Date(start.getTime() + i * dayMs));
  const previous = lagosDate(new Date(anchor.getTime() - (view === "week" ? 7 : 1) * dayMs));
  const next = lagosDate(new Date(anchor.getTime() + (view === "week" ? 7 : 1) * dayMs));
  const href = (d: string, v = view) => `/admin/calendar?date=${d}&view=${v}`;
  return <div className="pt-3 pb-6 md:pt-5">
    <div className="flex flex-wrap items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">Calendar</h1>{session.mode !== "live" && <DemoLabel />}</div>
    <p className="mt-1 text-small text-grey-500">Thelma’s shared schedule · Africa/Lagos</p>
    <nav aria-label="Calendar views" className="mt-5 flex flex-wrap items-center gap-2 text-small">
      <Link href={href(date,"day")} aria-current={view === "day" ? "page" : undefined} className={`rounded-pill px-4 py-2 ${view === "day" ? "bg-burgundy-700 text-white" : "bg-white text-burgundy-700"}`}>Day</Link>
      <Link href={href(date,"week")} aria-current={view === "week" ? "page" : undefined} className={`rounded-pill px-4 py-2 ${view === "week" ? "bg-burgundy-700 text-white" : "bg-white text-burgundy-700"}`}>Week</Link>
      <Link href={href(previous)} className="ml-auto rounded-pill bg-white px-4 py-2 text-burgundy-700" aria-label="Previous period">←</Link>
      <Link href={href(today)} className="rounded-pill bg-white px-4 py-2 text-burgundy-700">Today</Link>
      <Link href={href(next)} className="rounded-pill bg-white px-4 py-2 text-burgundy-700" aria-label="Next period">→</Link>
    </nav>
    <div className="mt-5 grid gap-3 md:grid-cols-7">{days.map((d) => {
      const key = lagosDate(d);
      const reservations = data.reservations.filter((r) => lagosDate(r.starts_at) === key);
      return <section key={key} aria-label={labelDate(d)} className={`min-h-44 rounded-panel bg-white p-4 shadow-panel ${view === "day" ? "md:col-span-7" : ""}`}>
        <h2 className="text-small font-semibold">{labelDate(d)}</h2>
        <div className="mt-3 grid gap-2">{reservations.length ? reservations.map((r) => <div key={r.id} className={`rounded-card p-3 text-small ${tone(r.kind)}`}>
          <p className="font-semibold capitalize">{r.kind} · {r.status}</p>
          <p>{labelTime(r.starts_at)}–{labelTime(r.ends_at)}</p>
          {r.enquiry_id && <Link href={`/admin/enquiries/${r.enquiry_id}`} className="font-semibold underline">Open enquiry</Link>}
          {r.booking_id && <Link href={r.kind === "coaching" ? `/admin/operations/coaching/${r.booking_id}` : `/admin/operations/engagements/${r.booking_id}`} className="font-semibold underline">Open booking</Link>}
          {data.canManage && ["travel","personal"].includes(r.kind) && r.status === "confirmed" &&
            <form action={releaseBlock.bind(null,r.id)} className="mt-2"><button className="text-small font-semibold underline">Remove block</button></form>}
        </div>) : <p className="text-micro text-grey-500">No reservations</p>}</div>
      </section>;
    })}</div>
    <div className="mt-6 grid gap-5 lg:grid-cols-2">
      <Panel><PanelTitle>Block time</PanelTitle>{data.canManage ? <BlockForm requestKey={randomUUID()} /> : <p className="mt-3 text-small text-grey-500">Calendar managers can add blocks here.</p>}</Panel>
      <Panel><PanelTitle>Weekly availability</PanelTitle>
        <ul className="mt-3 space-y-1 text-small">{data.rules.map((r) => <li key={r.id} className="flex items-center justify-between gap-2">
          <span>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][r.weekday]} · {r.local_start.slice(0,5)}–{r.local_end.slice(0,5)} · {r.active ? "Open" : "Paused"}</span>
          {data.canManage && <form action={toggleWeeklyWindow}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value={r.active ? "false" : "true"} />
            <button className="min-h-11 text-burgundy-700 underline">{r.active ? "Pause" : "Resume"}</button></form>}</li>)}</ul>
        {data.canManage && <WeeklyWindowForm />}
      </Panel>
      <Panel className="lg:col-span-2"><PanelTitle>Date exceptions</PanelTitle>
        <ul className="mt-3 space-y-1 text-small">{data.exceptions.map((e) => <li key={e.id}>{e.local_date} · {e.closed ? "Closed" : `${e.local_start?.slice(0,5)}–${e.local_end?.slice(0,5)}`} {e.reason && `· ${e.reason}`}</li>)}</ul>
        {data.canManage && <DateExceptionForm />}
      </Panel>
      <Panel className="lg:col-span-2"><PanelTitle sub="Confirmed items only. Anyone with the URL can see the generic event labels and times.">Calendar feed</PanelTitle>
        <p className="mt-3 text-small text-grey-700">Add this secret ICS URL to Google Calendar. Rotating it revokes the previous URL.</p>
        {data.canRotate && <CalendarFeedForm />}
      </Panel>
    </div>
  </div>;
}
