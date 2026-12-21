import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getCoachingBookingDetail } from "@/domain/ops/coaching-admin";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { StatusBadge } from "@/components/ui/labels";
import { CoachingOutcomeForm, MeetingLinkForm } from "@/components/admin/coaching-delivery-forms";

export const metadata: Metadata = { title: "Coaching booking" };
export const dynamic = "force-dynamic";
const local = (date: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(date);
export default async function CoachingBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  if (session.mode !== "live" || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const booking = await getCoachingBookingDetail(session.actor, id);
  if (!booking) notFound();
  return <div className="pt-3 pb-6 md:pt-5"><Link href="/admin/calendar" className="text-small font-semibold text-burgundy-700">← Calendar</Link>
    <h1 className="mt-4 font-display text-[1.75rem] md:text-[2rem]">{booking.reference} · Coaching</h1>
    <p className="mt-1 text-small text-grey-700">{booking.customer_name} · {booking.session_name}</p>
    <div className="mt-3 flex gap-2"><StatusBadge status="info">{booking.status.replaceAll("_"," ")}</StatusBadge>
      <StatusBadge status="neutral">Reservation {booking.reservation_status}</StatusBadge></div>
    <div className="mt-6 grid gap-5 lg:grid-cols-2"><Panel><PanelTitle>Session</PanelTitle>
      <p className="mt-3 text-small">{local(booking.scheduled_start_at)}–{local(booking.scheduled_end_at)} · {booking.mode.replaceAll("_"," ")}</p>
      {booking.mode === "virtual" && <MeetingLinkForm id={id} link={booking.meeting_link} />}
      {booking.status === "confirmed" && <CoachingOutcomeForm id={id} />}
    </Panel><Panel><PanelTitle>Reminders</PanelTitle><p className="mt-3 text-small">24 hours: {booking.reminder_24_at ? local(booking.reminder_24_at) : "Not scheduled"}</p>
      <p className="mt-1 text-small">1 hour: {booking.reminder_1_at ? local(booking.reminder_1_at) : "Not scheduled"}</p></Panel></div>
  </div>;
}
