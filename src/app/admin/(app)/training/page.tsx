import type { Metadata } from "next";
import Link from "next/link";
import { programmeStatusAction } from "./actions";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { CohortForm, ProgrammeForm } from "@/components/admin/training/forms";
import { COHORT_STATUS } from "@/components/admin/training/labels";
import { StatusBadge, type Status } from "@/components/ui/labels";
import { feeLabel, formatDay, listProgrammes, type CohortRow, type ProgrammeRow } from "@/domain/ops/training";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Training" };
export const dynamic = "force-dynamic";

const PROGRAMME_STATUS: Record<string, { tone: Status; label: string }> = {
  draft: { tone: "neutral", label: "Draft" },
  published: { tone: "success", label: "Published" },
  archived: { tone: "neutral", label: "Archived" },
};

function SeatBar({ taken, capacity }: { taken: number; capacity: number }) {
  const pct = Math.min(100, Math.round((taken / capacity) * 100));
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-pill bg-grey-200">
        <span className="block h-full rounded-pill bg-burgundy-700" style={{ width: `${pct}%` }} />
      </span>
      <span className="tabular text-micro font-semibold">{taken} of {capacity} seats</span>
    </div>
  );
}

function CohortItem({ c }: { c: CohortRow }) {
  const s = COHORT_STATUS[c.status] ?? COHORT_STATUS.draft!;
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-tile p-4 transition-colors duration-[200ms] hover:bg-pink-50">
      <div className="min-w-0">
        <Link href={`/admin/training/cohorts/${c.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">{c.name}</Link>
        <p className="text-micro text-grey-500">
          {formatDay(c.startsOn)} to {formatDay(c.endsOn)} · {feeLabel(c.feeKobo)}
          {c.waitlisted ? ` · ${c.waitlisted} waiting` : ""}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
        <SeatBar taken={c.taken} capacity={c.capacity} />
      </div>
    </li>
  );
}

function ProgrammeCard({ p }: { p: ProgrammeRow }) {
  const s = PROGRAMME_STATUS[p.status] ?? PROGRAMME_STATUS.draft!;
  const titleId = `prog-${p.id}`;
  return (
    <Panel aria-labelledby={titleId}>
      <PanelTitle
        id={titleId}
        sub={`${p.unitName} · /services/training · ${p.cohorts.length} ${p.cohorts.length === 1 ? "cohort" : "cohorts"}`}
        action={<StatusBadge status={s.tone}>{s.label}</StatusBadge>}
      >
        {p.title}
      </PanelTitle>
      {p.cohorts.length ? (
        <ul className="mt-3 -mx-2">{p.cohorts.map((c) => <CohortItem key={c.id} c={c} />)}</ul>
      ) : (
        <p className="mt-4 text-small text-grey-500">No cohorts yet. Add the first one below.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-grey-200 pt-4">
        <form action={programmeStatusAction}>
          <input type="hidden" name="id" value={p.id} />
          {p.status === "published" ? (
            <button name="to" value="draft" className="min-h-11 rounded-pill bg-grey-100 px-4 text-small font-semibold hover:text-burgundy-700">Unpublish</button>
          ) : p.status === "draft" ? (
            <button name="to" value="published" className="min-h-11 rounded-pill bg-grey-950 px-4 text-small font-semibold text-white">Publish</button>
          ) : (
            <button name="to" value="draft" className="min-h-11 rounded-pill bg-grey-100 px-4 text-small font-semibold hover:text-burgundy-700">Restore as draft</button>
          )}
        </form>
        <details className="w-full">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-pill bg-grey-100 px-4 text-small font-semibold hover:text-burgundy-700">Add a cohort</summary>
          <div className="mt-4 max-w-xl"><CohortForm programmeId={p.id} /></div>
        </details>
      </div>
    </Panel>
  );
}

/** TRN-001: programmes and their cohorts with live seat counts. */
export default async function TrainingAdminPage() {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const data = session.mode === "live" ? await listProgrammes(session.actor) : null;

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header>
        <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Training</h1>
        <p className="mt-1 text-small text-grey-500">Programmes, cohorts and seats. Paid seats confirm once the transfer is confirmed in Finance.</p>
      </header>
      {!data ? (
        <Panel className="mt-6">
          <p className="text-grey-700">Training opens once sign-in and the database are connected. Preview the public page at /services/training.</p>
        </Panel>
      ) : (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-5">
            {data.programmes.length ? data.programmes.map((p) => <ProgrammeCard key={p.id} p={p} />) : (
              <Panel><p className="text-grey-700">No programmes yet. Create the first one to start taking registrations.</p></Panel>
            )}
          </div>
          {data.units.length > 0 && (
            <Panel aria-labelledby="new-prog" className="self-start">
              <PanelTitle id="new-prog" sub="Starts as a draft. Nothing shows publicly until you publish it and open a cohort.">New programme</PanelTitle>
              <div className="mt-4"><ProgrammeForm units={data.units} /></div>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
