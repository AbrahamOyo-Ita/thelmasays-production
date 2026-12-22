import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { EmployerActions } from "@/components/admin/recruitment/forms";
import { StatusBadge } from "@/components/ui/labels";
import { EMPLOYER_STATUS } from "@/domain/rec/labels";
import { recruitmentOverview } from "@/domain/rec/recruitment";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Employers" };
export const dynamic = "force-dynamic";

/** REC-001, REC-002: check employers before their roles go live. */
export default async function EmployersAdmin() {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { rights, employers } = await recruitmentOverview(session.actor);
  if (!rights.write) notFound();
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/recruitment" className="inline-flex min-h-11 items-center text-small font-semibold text-grey-500 hover:text-grey-950">← Recruitment</Link>
      <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Employers</h1>
      <p className="mt-1 text-small text-grey-500">Check the organisation is real (CAC search, a call to the contact) before verifying. Only verified employers have live roles and see candidates.</p>
      <Panel aria-labelledby="emp-title" className="mt-6">
        <PanelTitle id="emp-title" sub="Waiting first.">All employers</PanelTitle>
        {employers.length === 0 ? <p className="mt-5 text-small text-grey-500">No employers yet. They register at /jobs/employers.</p> : (
          <ul className="mt-3 divide-y divide-grey-200">
            {employers.map((e) => {
              const s = EMPLOYER_STATUS[e.status];
              return (
                <li key={e.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{e.organisation}<StatusBadge status={s.tone}>{s.label}</StatusBadge></p>
                    <p className="text-small text-grey-700">{e.contactName} · <a href={`mailto:${e.email}`} className="text-burgundy-700 underline">{e.email}</a>{e.phone && <> · <a href={`tel:${e.phone}`} className="text-burgundy-700 underline">{e.phone}</a></>}</p>
                    <p className="text-micro text-grey-500">{[e.reference, e.industry, e.location, e.cacNumber && `CAC ${e.cacNumber}`, `registered ${formatDate(e.createdAt)}`].filter(Boolean).join(" · ")}</p>
                  </div>
                  {rights.publish && <EmployerActions id={e.id} status={e.status} />}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
