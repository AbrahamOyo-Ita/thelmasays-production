import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel } from "@/components/admin/dashboard/panel";
import { DemoLabel } from "@/components/ui/labels";
import { actionLabel, listAudit, metadataSummary, type AuditFilters, type AuditPage } from "@/domain/audit/log";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

function demoAudit(): AuditPage {
  const t = Date.now();
  return {
    allowed: true, nextCursor: null, actions: ["bank_transfer", "staff", "refund"],
    actors: [{ id: "demo-1", name: "Demo owner" }], units: [{ id: "demo-cc", name: "Crystal Clean" }],
    rows: [
      { id: "d1", occurredAt: new Date(t - 5 * 60_000), actorType: "user", actorName: "Demo owner", action: "bank_transfer.approved", unitName: "Crystal Clean", targetType: "bank_transfer", targetId: null, metadata: { received_kobo: 6000000, allocated_kobo: 6000000 } },
      { id: "d2", occurredAt: new Date(t - 3 * 3600_000), actorType: "user", actorName: "Demo owner", action: "staff.invited", unitName: null, targetType: "staff_invite", targetId: null, metadata: { role: "finance_officer" } },
      { id: "d3", occurredAt: new Date(t - 26 * 3600_000), actorType: "guest", actorName: null, action: "bank_transfer.submitted", unitName: "Crystal Clean", targetType: "bank_transfer", targetId: null, metadata: {} },
    ],
  };
}

const select = "min-h-11 w-full rounded-pill border-0 bg-white px-4 text-small font-semibold shadow-panel";

/** FND-AUD-03: filters live in the URL so a filtered view can be shared or bookmarked. */
export default async function AuditPageView({ searchParams }: { searchParams: Promise<AuditFilters> }) {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const sp = await searchParams;
  const demo = session.mode === "demo";
  const data = demo ? demoAudit() : await listAudit(session.actor, sp);
  if (!data.allowed) notFound();
  const filtered = Boolean(sp.actor || sp.unit || sp.action || sp.from || sp.to);
  const older = data.nextCursor ? `/admin/settings/audit?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => k !== "cursor" && v)), cursor: data.nextCursor })}` : null;

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/settings" className="text-grey-500 hover:text-burgundy-700">Settings</Link></p>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Audit log</h1>
          <p className="mt-1 text-small text-grey-500">Every sensitive change, who made it and when. Entries can never be edited or deleted.</p>
        </div>
        {demo && <DemoLabel />}
      </header>

      <form action="/admin/settings/audit" aria-label="Filter the audit log" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
        <div>
          <label htmlFor="f-actor" className="mb-1 block text-micro font-semibold text-grey-700">Person</label>
          <select id="f-actor" name="actor" defaultValue={sp.actor ?? ""} className={select}>
            <option value="">Everyone</option>
            {data.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-unit" className="mb-1 block text-micro font-semibold text-grey-700">Business</label>
          <select id="f-unit" name="unit" defaultValue={sp.unit ?? ""} className={select}>
            <option value="">Every business</option>
            {data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-action" className="mb-1 block text-micro font-semibold text-grey-700">Action</label>
          <select id="f-action" name="action" defaultValue={sp.action ?? ""} className={select}>
            <option value="">All actions</option>
            {data.actions.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-from" className="mb-1 block text-micro font-semibold text-grey-700">From</label>
          <input id="f-from" name="from" type="date" defaultValue={sp.from ?? ""} className={select} />
        </div>
        <div>
          <label htmlFor="f-to" className="mb-1 block text-micro font-semibold text-grey-700">To</label>
          <input id="f-to" name="to" type="date" defaultValue={sp.to ?? ""} className={select} />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="min-h-11 rounded-pill bg-grey-950 px-5 text-small font-semibold text-white">Filter</button>
          {filtered && <Link href="/admin/settings/audit" className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold shadow-panel hover:text-burgundy-700">Clear</Link>}
        </div>
      </form>

      <Panel className="mt-5" aria-label="Audit entries">
        {data.rows.length ? (
          <ul className="divide-y divide-grey-200">
            {data.rows.map((r) => (
              <li key={r.id} className="grid gap-1 py-3 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-4">
                <p className="tabular text-micro text-grey-500 md:pt-0.5">{formatDate(r.occurredAt)}, {formatTime(r.occurredAt)}</p>
                <div className="min-w-0">
                  <p className="font-semibold">{actionLabel(r.action)}</p>
                  <p className="text-small text-grey-700">
                    {r.actorName ?? (r.actorType === "guest" ? "A customer" : r.actorType === "provider" ? "Payment provider" : r.actorType === "system" ? "System" : "Team member")}
                    {r.unitName ? ` · ${r.unitName}` : ""}
                    {r.targetId ? ` · ${r.targetType} ${r.targetId.slice(-6)}` : ""}
                  </p>
                  {metadataSummary(r.metadata) && <p className="mt-0.5 truncate text-micro text-grey-500">{metadataSummary(r.metadata)}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-small text-grey-500">{filtered ? "No entries match these filters." : "Nothing recorded yet."}</p>
        )}
      </Panel>
      {older && (
        <div className="mt-4 text-center">
          <Link href={older} className="inline-flex min-h-11 items-center rounded-pill bg-white px-5 text-small font-semibold shadow-panel hover:text-burgundy-700">Older entries</Link>
        </div>
      )}
    </div>
  );
}
