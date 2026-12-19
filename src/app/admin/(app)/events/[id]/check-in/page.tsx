import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Scanner } from "@/components/admin/events/scanner";
import { checkInStats, getEvent } from "@/domain/evt/tickets";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Check-in" };
export const dynamic = "force-dynamic";

/** EVT-101..105: the door. Check-in staff see names and ticket types here, never emails or payments. */
export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id } = await params;
  const [e, stats] = await Promise.all([getEvent(session.actor, id), checkInStats(session.actor, id).catch(() => null)]);
  if (!e || !stats) notFound();
  return (
    <div className="mx-auto max-w-xl pt-3 pb-8 md:pt-5">
      <Link href={e.canManage ? `/admin/events/${e.id}` : "/admin/events"} className="inline-flex min-h-11 items-center text-small font-semibold text-grey-700 hover:text-burgundy-700">
        ← {e.canManage ? e.name : "Events"}
      </Link>
      <h1 className="mt-1 font-display text-[1.75rem] leading-tight tracking-[-0.02em]">Check-in</h1>
      <p className="mt-1 text-small text-grey-500">{e.name} · {formatDate(e.startsAt)}, {formatTime(e.startsAt)}. Each code admits once.</p>
      <div className="mt-5"><Scanner eventId={e.id} eventName={e.name} initial={stats} /></div>
    </div>
  );
}
