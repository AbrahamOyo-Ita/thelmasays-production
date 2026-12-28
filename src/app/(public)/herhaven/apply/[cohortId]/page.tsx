import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { ApplyForm } from "@/components/public/herhaven/apply-form";
import { DemoLabel } from "@/components/ui/labels";
import { demoHerHaven } from "@/content/demo-herhaven";
import { KIND_LABEL, listPublicHerHaven } from "@/domain/ops/herhaven";
import { feeLabel, formatDay } from "@/domain/ops/training";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";

export const metadata: Metadata = { title: "Apply to HerHaven", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default async function ApplyPage({ params }: { params: Promise<{ cohortId: string }> }) {
  const { cohortId } = await params;
  const live = databaseConfigured();
  const list = live ? await listPublicHerHaven().catch(() => []) : demoAllowed() ? demoHerHaven : [];
  const p = list.find((x) => x.cohortId === cohortId);
  if (!p) notFound();

  return (
    <section aria-labelledby="apply-title" className="container-x pt-10 pb-[var(--section-y)] md:pt-20">
      <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="text-small"><Link href="/herhaven" className="text-grey-500 hover:text-burgundy-700">HerHaven</Link></p>
          <p className="eyebrow mt-6 text-grey-500">{KIND_LABEL[p.kind]} · {p.cohortName}</p>
          <h1 id="apply-title" className="mt-3 font-display text-[2.5rem] leading-[1.05] tracking-[-0.02em] md:text-[3.25rem]">
            Apply to <em className="serif-em text-burgundy-700">{p.title}</em>
          </h1>
          {p.summary && <p className="mt-4 text-grey-700">{p.summary}</p>}
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t hairline pt-6 text-small">
            <div><dt className="text-grey-500">Dates</dt><dd className="mt-1 font-semibold">{formatDay(p.startsOn)} to {formatDay(p.endsOn)}</dd></div>
            <div><dt className="text-grey-500">Fee</dt><dd className="tabular mt-1 font-semibold">{feeLabel(p.feeKobo)}</dd></div>
            {p.location && <div><dt className="text-grey-500">Where</dt><dd className="mt-1 font-semibold">{p.location}</dd></div>}
          </dl>
          {p.feeKobo !== "0" && <p className="mt-4 text-small text-grey-500">You only pay if you are accepted. We email a pay link with your decision.</p>}
          {!live && <DemoLabel className="mt-6" />}
        </div>
        <ApplyForm cohortId={p.cohortId} title={p.title} form={p.form} />
      </div>
    </section>
  );
}
