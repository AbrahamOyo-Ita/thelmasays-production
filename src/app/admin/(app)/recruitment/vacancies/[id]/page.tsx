import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { PipelineBoard, VacancyForm, VacancyStatusButtons } from "@/components/admin/recruitment/forms";
import { StatusBadge } from "@/components/ui/labels";
import { VACANCY_STATUS } from "@/domain/rec/labels";
import { getVacancyBoard } from "@/domain/rec/recruitment";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Vacancy" };
export const dynamic = "force-dynamic";

const naira = (k: bigint | null) => (k === null ? "" : (k / 100n).toString());
const day = (d: Date | null) => (d ? new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10) : "");

/** REC-201..209: one vacancy, its details and its pipeline. */
export default async function VacancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireStaff();
  if (session.mode !== "live" || !z.uuid().safeParse(id).success) notFound();
  const r = await getVacancyBoard(session.actor, id);
  if (!r) notFound();
  const { rights, vacancy: v, cards, employers } = r;
  const s = VACANCY_STATUS[v.status];
  const editable = ["draft", "under_review"].includes(v.status) || rights.publish;
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/recruitment" className="inline-flex min-h-11 items-center text-small font-semibold text-grey-500 hover:text-grey-950">← Recruitment</Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{v.title}</h1>
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
        {v.status === "published" && <Link href={`/jobs/${v.slug}`} className="text-small font-semibold text-burgundy-700 underline underline-offset-4">View on site</Link>}
      </header>
      <p className="mt-1 text-small text-grey-500">{v.employer ? `${v.employer}${v.employerVerified ? "" : " (not verified yet)"}` : "No employer"} · {v.location}</p>
      <div className="mt-4"><VacancyStatusButtons id={v.id} status={v.status} canPublish={rights.publish} /></div>

      <Panel aria-labelledby="pipe-title" className="mt-6">
        <PanelTitle id="pipe-title" sub="Select cards to move several at once. Every rejection needs a reason.">Pipeline</PanelTitle>
        <div className="mt-4">
          {cards === null ? (
            <p className="text-small text-grey-500">Candidate details need the recruiter role and two-step sign-in.</p>
          ) : cards.length === 0 ? (
            <p className="text-small text-grey-500">No applications yet.{v.status !== "published" ? " Publish the vacancy to start receiving them." : ""}</p>
          ) : (
            <PipelineBoard vacancyId={v.id} canShare={rights.share} hasEmployer={Boolean(v.employer && v.employerVerified)}
              cards={cards.map((c) => ({ ...c, createdAt: c.createdAt.toISOString(),
                interview: c.interview ? { ...c.interview, startsAt: c.interview.startsAt.toISOString() } : null,
                share: c.share ? { ...c.share, expiresAt: c.share.expiresAt.toISOString() } : null }))} />
          )}
        </div>
      </Panel>

      <Panel aria-labelledby="det-title" className="mt-6">
        <PanelTitle id="det-title" sub={editable ? "Changes to a live vacancy show on the site at once." : "Only a recruitment manager can change a live vacancy."}>Details</PanelTitle>
        <div className="mt-4 max-w-3xl">
          <VacancyForm employers={employers} disabled={!editable} initial={{
            id: v.id, employerId: v.employerId ?? "", title: v.title, slug: v.slug, location: v.location, workMode: v.workMode, employmentType: v.employmentType,
            salaryMin: naira(v.salaryMinKobo), salaryMax: naira(v.salaryMaxKobo), salaryPeriod: v.salaryPeriod, summary: v.summary, description: v.description,
            closesAt: day(v.closesAt), showEmployer: v.showEmployer, allowReapply: v.allowReapply,
          }} />
        </div>
      </Panel>
    </div>
  );
}
