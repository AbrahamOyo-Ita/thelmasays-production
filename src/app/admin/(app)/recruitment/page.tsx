import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { VacancyForm } from "@/components/admin/recruitment/forms";
import { StatusBadge } from "@/components/ui/labels";
import { VACANCY_STATUS } from "@/domain/rec/labels";
import { recruitmentOverview } from "@/domain/rec/recruitment";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Recruitment" };
export const dynamic = "force-dynamic";

/** REC-201: vacancies and their pipelines. */
export default async function RecruitmentPage() {
  const session = await requireStaff();
  if (session.mode !== "live") {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Recruitment</h1>
        <p className="mt-2 text-small text-grey-500">Vacancies, applications and employers appear here once the database is connected. The public <Link href="/jobs" className="font-semibold text-burgundy-700 underline">jobs page</Link> shows demo roles until then.</p>
      </div>
    );
  }
  const { rights, vacancies, employers } = await recruitmentOverview(session.actor);
  if (!rights.write) {
    return <div className="pt-5"><h1 className="font-display text-[2rem]">Recruitment</h1><p className="mt-2 text-small text-grey-500">You need a recruitment role to see this. Ask the owner.</p></div>;
  }
  const toCheck = employers.filter((e) => e.status === "pending" || e.status === "under_review").length;
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Recruitment</h1>
          <p className="mt-1 text-small text-grey-500">{rights.candidates ? "Open a vacancy to work its pipeline." : "Candidate details need two-step sign-in. Turn it on in your account to see applications."}</p>
        </div>
        <Link href="/admin/recruitment/employers" className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-white px-5 text-small font-semibold shadow-panel hover:text-burgundy-700">
          Employers{toCheck > 0 && <span className="tabular rounded-pill bg-warning-50 px-2 text-warning-700">{toCheck} to check</span>}
        </Link>
      </header>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Panel aria-labelledby="vac-title">
          <PanelTitle id="vac-title" sub="Live first, then in review and drafts.">Vacancies</PanelTitle>
          {vacancies.length === 0 ? <p className="mt-5 text-small text-grey-500">No vacancies yet. Create the first on the right.</p> : (
            <ul className="mt-3 divide-y divide-grey-200">
              {vacancies.map((v) => {
                const s = VACANCY_STATUS[v.status];
                return (
                  <li key={v.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-tile px-2 py-3.5 hover:bg-pink-50">
                    <div className="min-w-0">
                      <Link href={`/admin/recruitment/vacancies/${v.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">{v.title}</Link>
                      <p className="truncate text-micro text-grey-500">{[v.employer, v.location, `${v.active} active of ${v.applications}`, `edited ${formatDate(v.updatedAt)}`].filter(Boolean).join(" · ")}</p>
                    </div>
                    <StatusBadge status={s.tone}>{s.label}</StatusBadge>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel aria-labelledby="new-vac" className="self-start">
          <PanelTitle id="new-vac" sub="Starts as a draft. A manager publishes.">New vacancy</PanelTitle>
          <div className="mt-4"><VacancyForm employers={employers.filter((e) => e.status !== "rejected").map((e) => ({ id: e.id, name: e.organisation }))} /></div>
        </Panel>
      </div>
    </div>
  );
}
