import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { EventForm, EventStatusButtons, OrderActions, PromoForm, TicketTypeForm } from "@/components/admin/events/forms";
import { EVENT_STATUS, ORDER_STATUS, toLocalInput } from "@/components/admin/events/labels";
import { buttonClass } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/labels";
import { getEvent, priceLabel } from "@/domain/evt/tickets";
import { requireStaff } from "@/lib/auth/staff";
import { formatNaira } from "@/lib/money";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Event" };
export const dynamic = "force-dynamic";

const nairaInput = (kobo: string) => (BigInt(kobo) / 100n).toLocaleString("en-NG");

export default async function EventAdmin({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id } = await params;
  const e = await getEvent(session.actor, id);
  if (!e) notFound();
  if (!e.canManage) redirect(`/admin/events/${id}/check-in`);
  const s = EVENT_STATUS[e.status]!;
  const sold = e.ticketTypes.reduce((n, t) => n + t.sold, 0);
  const revenue = e.orders.filter((o) => o.status === "confirmed").reduce((n, o) => n + BigInt(o.totalKobo), 0n);

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/events" className="inline-flex min-h-11 items-center text-small font-semibold text-grey-700 hover:text-burgundy-700">← All events</Link>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{e.name}</h1>
            <StatusBadge status={s.tone}>{s.label}</StatusBadge>
          </div>
          <p className="mt-1 text-small text-grey-500">{formatDate(e.startsAt)}, {formatTime(e.startsAt)}{e.venue ? ` · ${e.venue}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {e.status === "published" && <Link href={`/events/${e.slug}`} className={buttonClass("secondary")}>View public page</Link>}
          <Link href={`/admin/events/${e.id}/vendors`} className={buttonClass("secondary")}>Vendors</Link>
          <Link href={`/admin/events/${e.id}/check-in`} className={buttonClass("primary")}>Open check-in</Link>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Sold or held", `${sold} of ${e.capacity}`],
          ["Confirmed orders", String(e.orders.filter((o) => o.status === "confirmed").length)],
          ["Confirmed revenue", formatNaira(revenue)],
          ["Ticket types", String(e.ticketTypes.length)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-card bg-white p-4 shadow-[0_1px_2px_rgb(17_17_19/0.04)]">
            <dt className="text-micro text-grey-500">{k}</dt>
            <dd className="tabular mt-1 text-lg font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel aria-labelledby="types-title">
            <PanelTitle id="types-title" sub="Prices lock once a ticket of that type is sold.">Ticket types</PanelTitle>
            {e.ticketTypes.length === 0 && <p className="mt-3 text-small text-grey-500">Add at least one ticket type before publishing.</p>}
            <ul className="mt-3 flex flex-col gap-2">
              {e.ticketTypes.map((t) => (
                <li key={t.id}>
                  <details className="rounded-card border border-grey-200 bg-white">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{t.name}{t.visibility === "code" && <span className="ml-2 text-micro font-normal text-grey-500">Code only</span>}</span>
                        <span className="tabular block text-micro text-grey-500">{priceLabel(t.priceKobo)} · {t.sold} of {t.quantity} sold or held{t.active ? "" : " · Off sale"}</span>
                      </span>
                      <span className="text-small font-semibold text-burgundy-700">Edit</span>
                    </summary>
                    <div className="border-t border-grey-200 p-4">
                      <TicketTypeForm eventId={e.id} type={{ id: t.id, name: t.name, description: t.description, price: nairaInput(t.priceKobo), quantity: t.quantity,
                        perOrderLimit: t.perOrderLimit, salesStartAt: toLocalInput(t.salesStartAt), salesEndAt: toLocalInput(t.salesEndAt), visibility: t.visibility,
                        position: t.position, active: t.active, sold: t.sold }} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            <details className="mt-4 border-t border-grey-200 pt-4" open={e.ticketTypes.length === 0}>
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-semibold text-burgundy-700">New ticket type</summary>
              <div className="mt-3"><TicketTypeForm eventId={e.id} /></div>
            </details>
          </Panel>

          <Panel aria-labelledby="orders-title">
            <PanelTitle id="orders-title" sub="Held orders free their tickets when the 10 minutes run out.">Orders</PanelTitle>
            {e.orders.length === 0 ? (
              <p className="mt-3 text-small text-grey-500">No orders yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-grey-200">
                {e.orders.map((o) => {
                  const os = ORDER_STATUS[o.status]!;
                  return (
                    <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{o.buyer ?? o.email} <span className="tabular font-normal text-grey-500">· {o.reference}</span></p>
                        <p className="tabular truncate text-micro text-grey-500">
                          {o.tickets} {o.tickets === 1 ? "ticket" : "tickets"} · {priceLabel(o.totalKobo)} · {formatDate(o.createdAt)}, {formatTime(o.createdAt)}
                          {o.status === "reserved" && o.expiresAt ? ` · held until ${formatTime(o.expiresAt)}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={os.tone} className="self-start">{os.label}</StatusBadge>
                      <div className="col-span-2"><OrderActions id={o.id} eventId={e.id} reference={o.reference} status={o.status} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-5 self-start">
          <Panel aria-labelledby="status-title">
            <PanelTitle id="status-title" sub={e.status === "draft" ? "Hidden from the public." : undefined}>Status</PanelTitle>
            <div className="mt-4"><EventStatusButtons id={e.id} status={e.status} /></div>
          </Panel>
          <Panel aria-labelledby="promo-title">
            <PanelTitle id="promo-title" sub="Applied at checkout. Checked again by the database.">Promo codes</PanelTitle>
            {e.promos.length > 0 && (
              <ul className="mt-3 divide-y divide-grey-200">
                {e.promos.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="tabular font-semibold">{p.code}</span>
                    <span className="tabular text-micro text-grey-500">
                      {p.kind === "percent" ? `${p.amount}% off` : `${formatNaira(BigInt(p.amount))} off`} · {p.used}{p.maxUses ? ` of ${p.maxUses}` : ""} used
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 border-t border-grey-200 pt-4"><PromoForm eventId={e.id} /></div>
          </Panel>
          <Panel aria-labelledby="details-title">
            <PanelTitle id="details-title">Details</PanelTitle>
            <div className="mt-4">
              <EventForm units={[]} event={{ id: e.id, unitId: e.unitId, name: e.name, slug: e.slug, theme: e.theme, summary: e.summary, venue: e.venue, address: e.address,
                startsAt: toLocalInput(e.startsAt), endsAt: toLocalInput(e.endsAt), salesOpenAt: toLocalInput(e.salesOpenAt), salesCloseAt: toLocalInput(e.salesCloseAt),
                capacity: e.capacity, policies: e.policies, ticketStyle: e.ticketStyle }} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
