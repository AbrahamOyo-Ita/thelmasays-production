import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { MentorForm, NewProgrammeForm } from "@/components/admin/herhaven/forms";
import { acceptedLabel } from "@/components/admin/herhaven/labels";
import { StatusBadge } from "@/components/ui/labels";
import { getHerHavenSetup, KIND_LABEL, listApplications } from "@/domain/ops/herhaven";
import { requireStaff } from "@/lib/auth/staff";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "HerHaven" };
export const dynamic = "force-dynamic";

const FILTERS = [["", "All"], ["submitted", "New"], ["under_review", "Under review"], ["accepted", "Accepted"], ["waitlisted", "Waitlisted"], ["declined", "Declined"]] as const;

export default async function HerHavenAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">HerHaven</h1>
        <p className="mt-2 text-small text-grey-500">Applications appear here once the database is connected.</p>
      </div>
    );
  }
  const sp = await searchParams;
  const setup = await getHerHavenSetup(session.actor);
  if (!setup.canManage) notFound();
  const apps = await listApplications(session.actor, { status: sp.status });
  const fresh = apps.filter((a) => a.status === "submitted").length;

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">HerHaven</h1>
          <p className="mt-1 text-small text-grey-500">Applications, programmes and mentors. A person decides every application.</p>
        </div>
        {fresh > 0 && !sp.status && <StatusBadge status="info">{fresh} new</StatusBadge>}
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel aria-labelledby="apps-title">
          <PanelTitle id="apps-title" sub="Newest waiting first.">Applications</PanelTitle>
          <nav aria-label="Filter applications" className="mt-4 flex flex-wrap gap-1.5">
            {FILTERS.map(([v, l]) => {
              const on = (sp.status ?? "") === v;
              return (
                <Link key={v} href={v ? `/admin/herhaven?status=${v}` : "/admin/herhaven"} aria-current={on ? "page" : undefined}
                  className={cn("inline-flex min-h-10 items-center rounded-pill px-3.5 text-small font-semibold", on ? "bg-grey-950 text-white" : "bg-grey-100 text-grey-700 hover:bg-grey-200")}>
                  {l}
                </Link>
              );
            })}
          </nav>
          {apps.length === 0 ? (
            <p className="mt-5 text-small text-grey-500">{sp.status ? "No applications with this status." : "No applications yet. They arrive here as soon as someone applies."}</p>
          ) : (
            <ul className="mt-3 divide-y divide-grey-200">
              {apps.map((a) => {
                const s = acceptedLabel(a.status, a.paid);
                return (
                  <li key={a.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-tile px-2 py-3 hover:bg-pink-50">
                    <div className="min-w-0">
                      <Link href={`/admin/herhaven/applications/${a.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">
                        {a.name ?? "Applicant"} <span className="tabular font-normal text-grey-500">· {a.reference}</span>
                      </Link>
                      <p className="truncate text-micro text-grey-500">
                        {KIND_LABEL[a.kind]} · {a.programme}, {a.cohort} · {formatDate(a.createdAt)}{a.mentor ? ` · Mentor: ${a.mentor}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={s.tone} className="self-center">{s.label}</StatusBadge>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <div className="flex flex-col gap-5 self-start">
          <Panel aria-labelledby="progs-title">
            <PanelTitle id="progs-title" sub="Cohorts, dates, places and fees live on each programme.">Programmes</PanelTitle>
            {setup.programmes.length ? (
              <ul className="mt-3 flex flex-col gap-1">
                {setup.programmes.map((p) => (
                  <li key={p.id}>
                    <Link href={`/admin/herhaven/programmes/${p.id}`} className="flex min-h-12 items-center justify-between gap-3 rounded-tile px-3 py-2 hover:bg-pink-50">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{p.title}</span>
                        <span className="block text-micro text-grey-500">{KIND_LABEL[p.kind]} · {p.cohorts.length} {p.cohorts.length === 1 ? "cohort" : "cohorts"} · {p.form.length} questions</span>
                      </span>
                      <StatusBadge status={p.status === "published" ? "success" : "neutral"}>{p.status === "published" ? "Published" : p.status === "draft" ? "Draft" : "Archived"}</StatusBadge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-small text-grey-500">No programmes yet.</p>
            )}
            {setup.unitId && (
              <details className="mt-4 border-t border-grey-200 pt-4">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-semibold text-burgundy-700">New programme</summary>
                <div className="mt-3"><NewProgrammeForm unitId={setup.unitId} /></div>
              </details>
            )}
          </Panel>
          <Panel aria-labelledby="mentors-title">
            <PanelTitle id="mentors-title" sub="Matched by hand, with a reason (HHV-005).">Mentors</PanelTitle>
            {setup.mentors.length ? (
              <ul className="mt-3 divide-y divide-grey-200">
                {setup.mentors.map((m) => (
                  <li key={m.id} className="py-2.5">
                    <p className="font-semibold">{m.name}</p>
                    {m.focus && <p className="text-micro text-grey-500">{m.focus}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-small text-grey-500">No mentors yet.</p>
            )}
            {setup.unitId && <div className="mt-4 border-t border-grey-200 pt-4"><MentorForm unitId={setup.unitId} /></div>}
          </Panel>
        </div>
      </div>
    </div>
  );
}
