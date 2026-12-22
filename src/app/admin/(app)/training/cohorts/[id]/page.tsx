import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { assessmentAction, deleteSessionAction } from "../../completion-actions";
import { ApproveCompletion, CompletionRuleForm, RevokeCertificate, SessionForm } from "@/components/admin/training/completion";
import { CancelRegistration, CohortForm, CohortStatus } from "@/components/admin/training/forms";
import { COHORT_STATUS } from "@/components/admin/training/labels";
import { StatusBadge, type Status } from "@/components/ui/labels";
import { feeLabel, formatDay, getCohort, type RegistrationStatus } from "@/domain/ops/training";
import { getCompletion, type RosterRow } from "@/domain/ops/training-completion";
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
  const done = await getCompletion(session.actor, id);
  const canComplete = c.status === "running" || c.status === "completed";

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

      <div className={`mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 ${c.canManage ? "xl:grid-cols-[minmax(0,1fr)_24rem]" : ""}`}>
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
          <div className="flex flex-col gap-5 self-start xl:row-span-3">
            <Panel aria-labelledby="status-title">
              <PanelTitle id="status-title">Status</PanelTitle>
              <div className="mt-4"><CohortStatus id={c.id} status={c.status} /></div>
            </Panel>
            {done && (
              <Panel aria-labelledby="rule-title">
                <PanelTitle id="rule-title" sub="For every cohort of this programme.">Completion rule</PanelTitle>
                <div className="mt-4">
                  <CompletionRuleForm programmeId={done.programmeId} cohortId={c.id} pct={done.minPct} assessment={done.requiresAssessment} />
                </div>
              </Panel>
            )}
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

        {done && (
          <Panel aria-labelledby="sessions-title">
            <PanelTitle id="sessions-title" sub="Take attendance on your phone from 1 hour before each session."
              action={<span className="tabular rounded-pill bg-pink-100 px-2.5 py-1 text-micro font-bold text-burgundy-700">{done.sessions.length}</span>}>
              Sessions
            </PanelTitle>
            {done.sessions.length ? (
              <ul className="mt-3 divide-y divide-grey-200">
                {done.sessions.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold">{x.title}</p>
                      <p className="text-micro text-grey-500">{formatDate(x.startsAt)}, {formatTime(x.startsAt)} · {x.marked ? `${x.marked} marked` : "Not taken yet"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {x.started && done.canTakeAttendance && (
                        <Link href={`/admin/training/cohorts/${c.id}/sessions/${x.id}`} className="inline-flex min-h-11 items-center rounded-pill bg-grey-950 px-4 text-small font-semibold text-white">
                          {x.marked ? "Edit attendance" : "Take attendance"}<span className="sr-only">: {x.title}</span>
                        </Link>
                      )}
                      {done.canManage && x.marked === 0 && (
                        <form action={deleteSessionAction}>
                          <input type="hidden" name="id" value={x.id} />
                          <input type="hidden" name="cohortId" value={c.id} />
                          <button type="submit" className="min-h-11 px-2 text-small font-semibold text-grey-500 underline underline-offset-4 hover:text-danger-700">
                            Remove<span className="sr-only"> {x.title}</span>
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-small text-grey-500">No sessions yet. Add each class so attendance can be taken.</p>
            )}
            {done.canManage && c.status !== "cancelled" && (
              <div className="mt-5 border-t border-grey-200 pt-5">
                <SessionForm cohortId={c.id} defaultStart={`${c.startsOn}T10:00`} />
              </div>
            )}
          </Panel>
        )}

        {done && (
          <Panel aria-labelledby="completion-title">
            <PanelTitle id="completion-title"
              sub={`Rule: ${done.minPct}% attendance${done.requiresAssessment ? " and a passed assessment" : ""}. A person approves every certificate.`}>
              Completion and certificates
            </PanelTitle>
            {done.roster.length === 0 ? (
              <p className="mt-4 text-small text-grey-500">Confirmed people appear here.</p>
            ) : (
              <ul className="mt-3 divide-y divide-grey-200">
                {done.roster.map((r) => <RosterItem key={r.registrationId} r={r} cohortId={c.id} canManage={done.canManage} canComplete={canComplete} />)}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

function RosterItem({ r, cohortId, canManage, canComplete }: { r: RosterRow; cohortId: string; canManage: boolean; canComplete: boolean }) {
  const name = r.name ?? "Participant";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 py-3">
      <div className="min-w-0">
        <p className="truncate font-semibold">{name} <span className="tabular font-normal text-grey-500">· {r.reference}</span></p>
        <div className="mt-1.5 flex items-center gap-2">
          <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-pill bg-grey-200">
            <span className={`block h-full rounded-pill ${r.eligible ? "bg-success-700" : "bg-warning-700"}`} style={{ width: `${r.pct}%` }} />
          </span>
          <span className="tabular text-micro text-grey-700">{r.pct}% · {r.attended} of {r.held - r.excused} sessions{r.excused ? `, ${r.excused} excused` : ""}</span>
        </div>
        {r.needsAssessment && canManage && !r.certificateNumber && (
          <form action={assessmentAction} className="mt-2 flex flex-wrap items-center gap-1.5">
            <input type="hidden" name="registrationId" value={r.registrationId} />
            <input type="hidden" name="cohortId" value={cohortId} />
            <span className="text-micro text-grey-500">Assessment:</span>
            {(["yes", "no"] as const).map((v) => {
              const on = (v === "yes" && r.assessmentPassed === true) || (v === "no" && r.assessmentPassed === false);
              return (
                <button key={v} type="submit" name="passed" value={v} aria-pressed={on}
                  className={`min-h-9 rounded-pill px-3 text-micro font-semibold ${on ? "bg-grey-950 text-white" : "bg-grey-100 text-grey-700 hover:bg-grey-200"}`}>
                  {v === "yes" ? "Passed" : "Not passed"}<span className="sr-only"> for {name}</span>
                </button>
              );
            })}
          </form>
        )}
        {!r.eligible && !r.certificateNumber && r.reason && <p className="mt-1 text-micro text-grey-500">{r.reason}</p>}
      </div>
      <div className="flex flex-col items-end gap-1">
        {r.certificateNumber ? (
          <>
            <StatusBadge status={r.certificateStatus === "valid" ? "success" : "danger"}>{r.certificateStatus === "valid" ? "Certificate issued" : "Revoked"}</StatusBadge>
            <Link href={`/verify/${r.certificateNumber}`} className="tabular text-micro font-semibold text-burgundy-700 underline underline-offset-4">{r.certificateNumber}</Link>
            {canManage && r.certificateStatus === "valid" && <RevokeCertificate certificateId={r.certificateId!} cohortId={cohortId} number={r.certificateNumber} />}
          </>
        ) : canManage && canComplete ? (
          <ApproveCompletion registrationId={r.registrationId} cohortId={cohortId} eligible={r.eligible} name={name} />
        ) : (
          <StatusBadge status={r.eligible ? "success" : "neutral"}>{r.eligible ? "On track" : "In progress"}</StatusBadge>
        )}
      </div>
    </li>
  );
}
