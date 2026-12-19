import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DecisionForm, MatchForm } from "@/components/admin/herhaven/forms";
import { acceptedLabel, APPLICATION_STATUS } from "@/components/admin/herhaven/labels";
import { StatusBadge } from "@/components/ui/labels";
import { getApplication, KIND_LABEL } from "@/domain/ops/herhaven";
import { feeLabel, formatDay } from "@/domain/ops/training";
import { requireStaff } from "@/lib/auth/staff";
import { formatNaira } from "@/lib/money";
import { formatNgPhone } from "@/lib/phone";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Application" };
export const dynamic = "force-dynamic";

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id } = await params;
  const a = await getApplication(session.actor, id);
  if (!a) notFound();
  const s = acceptedLabel(a.status, a.paid);

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/herhaven" className="text-grey-500 hover:text-burgundy-700">HerHaven</Link></p>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{a.name ?? "Applicant"}</h1>
          <p className="mt-1 text-small text-grey-500">
            <span className="tabular">{a.reference}</span> · {KIND_LABEL[a.kind]} · {a.programme}, {a.cohort} · {feeLabel(a.feeKobo)} · applied {formatDate(a.createdAt)}
          </p>
        </div>
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-5">
          <Panel aria-labelledby="answers-title">
            <PanelTitle id="answers-title">Answers</PanelTitle>
            <dl className="mt-4 flex flex-col gap-4">
              <div><dt className="text-micro font-semibold text-grey-500">Contact</dt><dd className="mt-0.5">{a.email}{a.phone ? ` · ${formatNgPhone(a.phone)}` : ""}</dd></div>
              {a.answers.length === 0 && <p className="text-small text-grey-500">No extra questions were asked.</p>}
              {a.answers.map((x) => (
                <div key={x.id}>
                  <dt className="text-micro font-semibold text-grey-500">{x.label}</dt>
                  <dd className="mt-0.5 whitespace-pre-line">
                    {x.kind === "file" ? (
                      <a href={`/admin/herhaven/applications/${a.id}/files/${x.id}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy-700 underline underline-offset-4">
                        Open file<span className="sr-only">: {x.label}</span>
                      </a>
                    ) : x.kind === "date" ? formatDay(x.value) : x.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel aria-labelledby="history-title">
            <PanelTitle id="history-title">History</PanelTitle>
            <ol className="mt-3 flex flex-col gap-2.5">
              {a.history.map((h, i) => (
                <li key={i} className="text-small">
                  <span className="font-semibold">{APPLICATION_STATUS[h.to]?.label ?? h.to}</span>
                  <span className="text-grey-500"> · {formatDate(h.at)}, {formatTime(h.at)}</span>
                  {h.note && <p className="text-grey-700">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="flex flex-col gap-5 self-start">
          {a.next.length > 0 && (
            <Panel aria-labelledby="decide-title">
              <PanelTitle id="decide-title" sub="The applicant is emailed on accept, waitlist or decline.">Decision</PanelTitle>
              <div className="mt-4"><DecisionForm id={a.id} next={a.next} /></div>
            </Panel>
          )}
          {a.status === "accepted" && (
            <Panel aria-labelledby="pay-title">
              <PanelTitle id="pay-title">Payment</PanelTitle>
              <p className="mt-3 text-small text-grey-700">
                {a.feeKobo === "0" ? "Free programme. Nothing to pay."
                  : !a.billed ? "The invoice is being prepared. It is sent within a minute."
                  : a.paid ? "Paid in full." : "Awaiting payment. The pay link was emailed to the applicant."}
                {a.invoice && <> Invoice <span className="tabular">{a.invoice.number}</span>: {formatNaira(BigInt(a.invoice.outstandingKobo))} outstanding.</>}
              </p>
            </Panel>
          )}
          {a.kind === "mentorship" && a.status === "accepted" && a.canDecide && (
            <Panel aria-labelledby="mentor-title">
              <PanelTitle id="mentor-title" sub="Choosing again keeps the earlier match in the history.">Mentor</PanelTitle>
              {a.match && (
                <div className="mt-3 rounded-card bg-pink-50 p-3 text-small">
                  <p className="font-semibold">{a.match.mentor}</p>
                  <p className="text-grey-700">{a.match.reason}</p>
                </div>
              )}
              <div className="mt-4"><MatchForm id={a.id} mentors={a.mentors} /></div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
