import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { EventForm } from "@/components/admin/events/forms";
import { EVENT_STATUS } from "@/components/admin/events/labels";
import { StatusBadge } from "@/components/ui/labels";
import { listEvents } from "@/domain/evt/tickets";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Events" };
export const dynamic = "force-dynamic";

/** EVT-001: events, ticket sales and the door. */
export default async function EventsAdmin() {
  const session = await requireStaff();
  if (session.mode !== "live") {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Events</h1>
        <p className="mt-2 text-small text-grey-500">Events and ticket sales appear here once the database is connected.</p>
      </div>
    );
  }
  const { events, units } = await listEvents(session.actor);
  const upcoming = events.filter((e) => e.status === "published" && e.startsAt > new Date());

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header>
        <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Events</h1>
        <p className="mt-1 text-small text-grey-500">Tickets hold for 10 minutes while people pay. The database never sells past capacity.</p>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Panel aria-labelledby="events-title">
          <PanelTitle id="events-title" sub={upcoming.length ? `${upcoming.length} on sale now.` : "Newest first."}>All events</PanelTitle>
          {events.length === 0 ? (
            <p className="mt-5 text-small text-grey-500">No events yet.{units.length ? " Create the first one on the right." : ""}</p>
          ) : (
            <ul className="mt-3 divide-y divide-grey-200">
              {events.map((e) => {
                const s = EVENT_STATUS[e.status]!;
                const pct = Math.min(100, Math.round((e.sold / e.capacity) * 100));
                return (
                  <li key={e.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-tile px-2 py-3.5 hover:bg-pink-50">
                    <div className="min-w-0">
                      <Link href={e.canManage ? `/admin/events/${e.id}` : `/admin/events/${e.id}/check-in`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">
                        {e.name}
                      </Link>
                      <p className="truncate text-micro text-grey-500">{formatDate(e.startsAt)}, {formatTime(e.startsAt)}{e.venue ? ` · ${e.venue}` : ""}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-pill bg-grey-200">
                          <span className="block h-full rounded-pill bg-burgundy-700" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="tabular text-micro font-semibold">{e.sold} of {e.capacity} sold{e.admitted ? ` · ${e.admitted} in` : ""}</span>
                      </div>
                    </div>
                    <StatusBadge status={s.tone}>{s.label}</StatusBadge>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {units.length > 0 && (
          <Panel aria-labelledby="new-event-title" className="self-start">
            <PanelTitle id="new-event-title" sub="Starts as a draft. Nothing is public until you publish.">New event</PanelTitle>
            <div className="mt-4"><EventForm units={units} /></div>
          </Panel>
        )}
      </div>
    </div>
  );
}
