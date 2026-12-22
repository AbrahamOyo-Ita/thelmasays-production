import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { programmeStatusAction } from "@/app/admin/(app)/training/actions";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { FormBuilder } from "@/components/admin/herhaven/forms";
import { CohortForm } from "@/components/admin/training/forms";
import { COHORT_STATUS } from "@/components/admin/training/labels";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/labels";
import { getHerHavenSetup, KIND_LABEL } from "@/domain/ops/herhaven";
import { feeLabel, formatDay } from "@/domain/ops/training";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "HerHaven programme" };
export const dynamic = "force-dynamic";

export default async function HerHavenProgramme({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id } = await params;
  const setup = await getHerHavenSetup(session.actor);
  const p = setup.programmes.find((x) => x.id === id);
  if (!p || !setup.canManage) notFound();

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/herhaven" className="text-grey-500 hover:text-burgundy-700">HerHaven</Link></p>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{p.title}</h1>
          <p className="mt-1 text-small text-grey-500">{KIND_LABEL[p.kind]} · /herhaven · {p.summary || "No summary yet"}</p>
        </div>
        <form action={programmeStatusAction} className="flex items-center gap-2">
          <input type="hidden" name="id" value={p.id} />
          <StatusBadge status={p.status === "published" ? "success" : "neutral"}>{p.status === "published" ? "Published" : p.status === "draft" ? "Draft" : "Archived"}</StatusBadge>
          {p.status !== "published" && <Button type="submit" name="to" value="published">Publish</Button>}
          {p.status === "published" && <Button type="submit" name="to" value="draft" variant="secondary">Unpublish</Button>}
        </form>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Panel aria-labelledby="form-title">
          <PanelTitle id="form-title" sub="Name, email and phone are always asked. Add up to 12 questions: short or long answer, choice, date or file.">
            Application questions
          </PanelTitle>
          <div className="mt-5"><FormBuilder programmeId={p.id} initial={p.form} /></div>
        </Panel>
        <div className="flex flex-col gap-5 self-start">
          <Panel aria-labelledby="cohorts-title">
            <PanelTitle id="cohorts-title" sub="Open a cohort to take applications.">Cohorts</PanelTitle>
            {p.cohorts.length ? (
              <ul className="mt-3 divide-y divide-grey-200">
                {p.cohorts.map((c) => {
                  const s = COHORT_STATUS[c.status] ?? COHORT_STATUS.draft!;
                  return (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <Link href={`/admin/training/cohorts/${c.id}`} className="font-semibold hover:text-burgundy-700">{c.name}</Link>
                        <p className="text-micro text-grey-500">
                          {formatDay(c.startsOn)} · {feeLabel(c.feeKobo)} · {c.accepted} of {c.capacity} accepted{c.pending ? ` · ${c.pending} to review` : ""}
                        </p>
                      </div>
                      <StatusBadge status={s.tone}>{s.label}</StatusBadge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-small text-grey-500">No cohorts yet.</p>
            )}
            <details className="mt-4 border-t border-grey-200 pt-4">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-semibold text-burgundy-700">New cohort</summary>
              <div className="mt-3"><CohortForm programmeId={p.id} /></div>
            </details>
          </Panel>
        </div>
      </div>
    </div>
  );
}
