import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { vendorsOpenAction } from "../../actions";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { VENDOR_STATUS } from "@/components/admin/events/labels";
import { SlotForm, VendorDecision } from "@/components/admin/events/vendor-forms";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/labels";
import { getEvent } from "@/domain/evt/tickets";
import { CATEGORY_LABEL, getVendorBoard } from "@/domain/evt/vendors";
import { requireStaff } from "@/lib/auth/staff";
import { formatNaira } from "@/lib/money";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Vendors" };
export const dynamic = "force-dynamic";

const fee = (kobo: string) => (kobo === "0" ? "Free" : formatNaira(BigInt(kobo)));
const nairaInput = (kobo: string) => (BigInt(kobo) / 100n).toLocaleString("en-NG");

/** EVT-201..204: vendor applications and named spaces for one event. */
export default async function VendorsAdmin({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id } = await params;
  const [e, board] = await Promise.all([getEvent(session.actor, id), getVendorBoard(session.actor, id)]);
  if (!e || !board) notFound();
  const slotOptions = board.slots.filter((s) => s.active).map((s) => ({ id: s.id, label: `${s.name} · ${fee(s.feeKobo)}${s.hasPower ? " · power" : ""}`, free: !s.heldBy }));
  const live = board.applications.filter((a) => !["rejected", "cancelled", "refunded"].includes(a.status));
  const closed = board.applications.filter((a) => ["rejected", "cancelled", "refunded"].includes(a.status));

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href={`/admin/events/${e.id}`} className="inline-flex min-h-11 items-center text-small font-semibold text-grey-700 hover:text-burgundy-700">← {e.name}</Link>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Vendors</h1>
          <p className="mt-1 text-small text-grey-500">Approving holds a space and sends a pay link for 72 hours. Unpaid spaces free themselves.</p>
        </div>
        <form action={vendorsOpenAction} className="flex items-center gap-3">
          <input type="hidden" name="eventId" value={e.id} />
          <input type="hidden" name="open" value={board.open ? "0" : "1"} />
          <StatusBadge status={board.open ? "success" : "neutral"}>{board.open ? "Taking applications" : "Applications closed"}</StatusBadge>
          <Button type="submit" variant={board.open ? "secondary" : "primary"}>{board.open ? "Close applications" : "Open applications"}</Button>
        </form>
      </header>
      {board.open && e.status === "published" && (
        <p className="mt-3 text-small text-grey-700">Public form: <Link href={`/events/${e.slug}/vendors`} className="font-semibold text-burgundy-700 underline underline-offset-4">/events/{e.slug}/vendors</Link></p>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel aria-labelledby="apps-title">
          <PanelTitle id="apps-title" sub={`${live.length} active, ${closed.length} closed.`}>Applications</PanelTitle>
          {board.applications.length === 0 ? (
            <p className="mt-4 text-small text-grey-500">{board.open ? "No applications yet. They arrive here as soon as a vendor applies." : "Open applications to start taking vendors."}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {[...live, ...closed].map((a) => {
                const s = VENDOR_STATUS[a.status]!;
                return (
                  <li key={a.id}>
                    <details className="rounded-card border border-grey-200 bg-white" open={a.status === "submitted" && live.length <= 3}>
                      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{a.businessName} <span className="tabular font-normal text-grey-500">· {a.reference}</span></span>
                          <span className="block truncate text-micro text-grey-500">
                            {CATEGORY_LABEL[a.category]}{a.slotName ? ` · Space ${a.slotName}` : ""}{a.status === "awaiting_payment" && a.payBy ? ` · pay by ${formatDate(a.payBy)}, ${formatTime(a.payBy)}` : ""}
                          </span>
                        </span>
                        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
                      </summary>
                      <div className="flex flex-col gap-4 border-t border-grey-200 p-4">
                        <dl className="grid gap-3 text-small sm:grid-cols-2">
                          <div><dt className="text-grey-500">Contact</dt><dd className="font-semibold">{a.contact ?? "Not given"}</dd><dd>{a.email}{a.phone ? ` · ${a.phone}` : ""}</dd></div>
                          <div><dt className="text-grey-500">Needs</dt><dd>{a.spaceNeeds || "Nothing special"}{a.needsPower ? ". Power needed." : ""}</dd></div>
                          <div className="sm:col-span-2"><dt className="text-grey-500">Products</dt><dd className="whitespace-pre-line">{a.products}</dd></div>
                          {a.documents.length > 0 && (
                            <div className="sm:col-span-2"><dt className="text-grey-500">Documents</dt>
                              <dd className="flex flex-wrap gap-x-4">{a.documents.map((d, i) => (
                                <a key={i} href={`/admin/events/${e.id}/vendors/${a.id}/documents/${i + 1}`} target="_blank" rel="noopener noreferrer"
                                  className="inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">{d.label}</a>
                              ))}</dd>
                            </div>
                          )}
                          {a.note && <div className="sm:col-span-2"><dt className="text-grey-500">Note</dt><dd>{a.note}</dd></div>}
                        </dl>
                        <VendorDecision id={a.id} eventId={e.id} status={a.status} slotId={a.slotId} slots={slotOptions} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel aria-labelledby="slots-title" className="self-start">
          <PanelTitle id="slots-title" sub="Named spaces, each with its own fee.">Spaces</PanelTitle>
          {board.slots.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {board.slots.map((s) => (
                <li key={s.id}>
                  <details className="rounded-card border border-grey-200 bg-white">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5">
                      <span className="min-w-0">
                        <span className="block font-semibold">{s.name}{!s.active && <span className="ml-2 text-micro font-normal text-grey-500">Off</span>}</span>
                        <span className="tabular block truncate text-micro text-grey-500">{fee(s.feeKobo)}{s.hasPower ? " · power" : ""} · {s.heldBy ?? "Free"}</span>
                      </span>
                      <span className="text-small font-semibold text-burgundy-700">Edit</span>
                    </summary>
                    <div className="border-t border-grey-200 p-4">
                      <SlotForm eventId={e.id} slot={{ id: s.id, name: s.name, description: s.description, fee: nairaInput(s.feeKobo), hasPower: s.hasPower, active: s.active }} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-grey-200 pt-4"><SlotForm eventId={e.id} /></div>
        </Panel>
      </div>
    </div>
  );
}
