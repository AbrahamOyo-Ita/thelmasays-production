import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { DuplicateActions, NoteForm } from "@/components/admin/customers/forms";
import { ORDER_STATUS } from "@/components/admin/events/labels";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { StatusBadge, type Status } from "@/components/ui/labels";
import { getCustomer } from "@/domain/crm/customers";
import { ENQUIRY_STATUS_LABEL, type EnquiryStatus } from "@/domain/crm/enquiry-status";
import { requireStaff } from "@/lib/auth/staff";
import { formatNaira } from "@/lib/money";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Customer" };
export const dynamic = "force-dynamic";

const PAY: Record<string, { tone: Status; label: string }> = {
  unpaid: { tone: "warning", label: "Unpaid" }, pending: { tone: "info", label: "Pending" }, partially_paid: { tone: "warning", label: "Part paid" },
  paid: { tone: "success", label: "Paid" }, overpaid: { tone: "info", label: "Overpaid" }, refund_pending: { tone: "info", label: "Refund pending" },
  refunded: { tone: "neutral", label: "Refunded" }, partially_refunded: { tone: "neutral", label: "Part refunded" }, disputed: { tone: "danger", label: "Disputed" }, reversed: { tone: "danger", label: "Reversed" },
};
const REG: Record<string, string> = { held: "Seat held", awaiting_review: "Receipt to check", confirmed: "Confirmed", waitlisted: "Waitlist", offered: "Seat offered", expired: "Expired", cancelled: "Cancelled" };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-small text-grey-500">{children}</p>;
}

/** FND-CRM-01..05: the person, and everything they have done with the businesses you work in. */
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireStaff();
  if (session.mode !== "live" || !z.uuid().safeParse(id).success) notFound();
  const c = await getCustomer(session.actor, id);
  if (!c) notFound();

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/customers" className="inline-flex min-h-11 items-center text-small font-semibold text-grey-500 hover:text-grey-950">← Customers</Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{c.name}</h1>
        {c.hasAccount && <StatusBadge status="info">Has an account</StatusBadge>}
      </header>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-small">
        {c.email && <div><dt className="sr-only">Email</dt><dd><a href={`mailto:${c.email}`} className="font-semibold text-burgundy-700 underline underline-offset-4">{c.email}</a>{c.emailVerified && <span className="text-grey-500"> · verified</span>}</dd></div>}
        {c.phone && <div><dt className="sr-only">Phone</dt><dd><a href={`tel:${c.phone}`} className="font-semibold text-burgundy-700 underline underline-offset-4">{c.phone}</a>{c.phoneVerified && <span className="text-grey-500"> · verified</span>}</dd></div>}
        <div><dt className="sr-only">First seen</dt><dd className="text-grey-500">Customer since {formatDate(c.createdAt)}</dd></div>
      </dl>

      {c.duplicates.length > 0 && (
        <Panel aria-labelledby="dup-title" className="mt-6 ring-1 ring-warning-700/30">
          <PanelTitle id="dup-title" sub="Matched on the same email or phone. Check before merging.">Possible duplicates</PanelTitle>
          <ul className="mt-3 divide-y divide-grey-200">
            {c.duplicates.map((d) => (
              <li key={d.candidateId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/customers/${d.id}`} className="font-semibold underline underline-offset-4">{d.name}</Link>
                  <p className="text-micro text-grey-500">{[d.email, d.phone].filter(Boolean).join(" · ")} · {d.reason === "same_phone" ? "same phone" : "same email"}</p>
                </div>
                <DuplicateActions keepId={c.id} otherId={d.id} candidateId={d.candidateId} name={d.name} />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel aria-labelledby="enq-title">
            <PanelTitle id="enq-title">Enquiries</PanelTitle>
            {c.enquiries.length === 0 ? <Empty>No enquiries in your businesses.</Empty> : (
              <ul className="mt-3 divide-y divide-grey-200">
                {c.enquiries.map((e) => (
                  <li key={e.id} className="relative flex items-center justify-between gap-3 rounded-tile px-2 py-3 hover:bg-pink-50">
                    <div className="min-w-0">
                      <Link href={`/admin/enquiries/${e.id}`} className="font-semibold after:absolute after:inset-0 after:content-['']">{e.reference}</Link>
                      <p className="truncate text-micro text-grey-500">{e.unit} · {e.service.replace(/[-_]/g, " ")} · {formatDate(e.createdAt)}</p>
                    </div>
                    <span className="text-small font-semibold">{ENQUIRY_STATUS_LABEL[e.status as EnquiryStatus] ?? e.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {c.invoices && (
            <Panel aria-labelledby="inv-title">
              <PanelTitle id="inv-title">Invoices</PanelTitle>
              {c.invoices.length === 0 ? <Empty>No invoices.</Empty> : (
                <ul className="mt-3 divide-y divide-grey-200">
                  {c.invoices.map((i) => {
                    const s = i.status ? PAY[i.status] : undefined;
                    return (
                      <li key={i.number} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 py-3">
                        <div className="min-w-0"><p className="font-semibold">{i.number}</p><p className="truncate text-micro text-grey-500">{i.unit} · {formatDate(i.issuedAt)}</p></div>
                        <p className="tabular text-right text-small"><span className="font-semibold">{formatNaira(BigInt(i.totalKobo))}</span>{BigInt(i.outstandingKobo) > 0n && <span className="block text-micro text-grey-500">{formatNaira(BigInt(i.outstandingKobo))} due</span>}</p>
                        {s && <StatusBadge status={s.tone}>{s.label}</StatusBadge>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          )}

          {(c.registrations.length > 0 || c.orders.length > 0) && (
            <Panel aria-labelledby="book-title">
              <PanelTitle id="book-title">Training and events</PanelTitle>
              <ul className="mt-3 divide-y divide-grey-200">
                {c.registrations.map((r) => (
                  <li key={r.reference} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0"><p className="font-semibold">{r.programme}</p><p className="text-micro text-grey-500">{r.reference} · {formatDate(r.createdAt)}</p></div>
                    <span className="text-small font-semibold">{REG[r.status] ?? r.status}</span>
                  </li>
                ))}
                {c.orders.map((o) => {
                  const s = ORDER_STATUS[o.status];
                  return (
                    <li key={o.reference} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0"><p className="font-semibold">{o.event}</p><p className="text-micro text-grey-500">{o.reference} · {formatDate(o.createdAt)}{BigInt(o.totalKobo) > 0n ? ` · ${formatNaira(BigInt(o.totalKobo))}` : " · Free"}</p></div>
                      {s && <StatusBadge status={s.tone}>{s.label}</StatusBadge>}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>

        <Panel aria-labelledby="notes-title" className="self-start">
          <PanelTitle id="notes-title" sub="Each note is visible only to staff of its business.">Notes</PanelTitle>
          {c.noteUnits.length > 0 && <div className="mt-4"><NoteForm customerId={c.id} units={c.noteUnits} /></div>}
          {c.notes.length === 0 ? <Empty>No notes yet.</Empty> : (
            <ol className="mt-5 flex flex-col gap-4 border-t border-grey-200 pt-4">
              {c.notes.map((n) => (
                <li key={n.id}>
                  <p className="text-micro text-grey-500">{n.unit} · {formatDate(n.createdAt)}, {formatTime(n.createdAt)}{n.mine ? " · you" : ""}</p>
                  <p className="mt-1 whitespace-pre-line text-small">{n.body}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
