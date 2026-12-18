import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { CancelRegistration, CohortForm, CohortStatus } from "@/components/admin/training/forms";
import { COHORT_STATUS } from "@/components/admin/training/labels";
import { StatusBadge, type Status } from "@/components/ui/labels";
import { feeLabel, formatDay, getCohort, type RegistrationStatus } from "@/domain/ops/training";
import { requireStaff } from "@/lib/auth/staff";
import { formatNgPhone } from "@/lib/phone";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Cohort" };
export const dynamic = "force-dynamic";

const REG: Record<RegistrationStatus, { tone: Status; label: string }> = {
  held: { tone: "warning", label: "Seat held" },
  offered: { tone: "warning", label: "Seat offered" },
  awaiting_review: { tone: "info", label: "Receipt to check" },
  confirmed: { tone: "success", label: "Confirmed" },
  waitlisted: { tone: "neutral", label: "Waitlist" },
  expired: { tone: "neutral", label: "Hold ran out" },
  cancelled: { tone: "danger", label: "Cancelled" },
};

const lagosInput = (d: Date) => new Date(d.getTime() + 60 * 60_000).toISOString().slice(0, 16);

export default async function CohortPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id } = await params;
  const c = await getCohort(session.actor, id);
  if (!c) notFound();
  const s = COHORT_STATUS[c.status] ?? COHORT_STATUS.draft!;
  const active = c.registrations.filter((r) => r.status !== "cancelled" && r.status !== "expired");

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/training" className="text-grey-500 hover:text-burgundy-700">Training</Link></p>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{c.programmeTitle}: {c.name}</h1>
          <p className="mt-1 text-small text-grey-500">
            {c.unitName} · {formatDay(c.startsOn)} to {formatDay(c.endsOn)} · {feeLabel(c.feeKobo)} · {c.taken} of {c.capacity} seats taken
          </p>
        </div>
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel aria-labelledby="regs-title">
          <PanelTitle id="regs-title" sub="Held seats free up by themselves if nobody pays. Receipts are checked in Finance."
            action={<span className="tabular rounded-pill bg-pink-100 px-2.5 py-1 text-micro font-bold text-burgundy-700">{active.length}</span>}>
            Registrations
          </PanelTitle>
          {c.registrations.length ? (
            <ul className="mt-3 divide-y divide-grey-200">
              {c.registrations.map((r) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.name ?? "Customer"} <span className="tabular font-normal text-grey-500">· {r.reference}</span></p>
                    <p className="truncate text-micro text-grey-500">
                      {[r.email, r.phone ? formatNgPhone(r.phone) : null].filter(Boolean).join(" · ")}
                      {r.holdExpiresAt && (r.status === "held" || r.status === "offered") ? ` · until ${formatDate(r.holdExpiresAt)}, ${formatTime(r.holdExpiresAt)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={REG[r.status].tone}>{REG[r.status].label}</StatusBadge>
                    {c.canManage && r.status !== "cancelled" && r.status !== "expired" && <CancelRegistration id={r.id} cohortId={c.id} reference={r.reference} />}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-small text-grey-500">No registrations yet.</p>
          )}
        </Panel>

        {c.canManage && (
          <div className="flex flex-col gap-5 self-start">
            <Panel aria-labelledby="status-title">
              <PanelTitle id="status-title">Status</PanelTitle>
              <div className="mt-4"><CohortStatus id={c.id} status={c.status} /></div>
            </Panel>
            <Panel aria-labelledby="edit-title">
              <PanelTitle id="edit-title" sub="Changing the fee affects new registrations only.">Details</PanelTitle>
              <div className="mt-4">
                <CohortForm programmeId={c.programmeId} cohort={{
                  id: c.id, name: c.name, startsOn: c.startsOn, endsOn: c.endsOn, schedule: c.schedule, location: c.location, capacity: c.capacity,
                  fee: (BigInt(c.feeKobo) / 100n).toString(), closesAt: c.closesAt ? lagosInput(c.closesAt) : "",
                }} />
              </div>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}
