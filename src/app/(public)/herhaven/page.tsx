import Link from "next/link";
import { JsonLd } from "@/components/public/json-ld";
import { PageHero } from "@/components/public/page-hero";
import { PicnicFeature, picnicUpcoming } from "@/components/public/picnic/feature";
import { buttonClass } from "@/components/ui/button";
import { DemoLabel } from "@/components/ui/labels";
import { demoHerHaven } from "@/content/demo-herhaven";
import { KIND_LABEL, listPublicHerHaven, type PublicProgramme } from "@/domain/ops/herhaven";
import { feeLabel, formatDay } from "@/domain/ops/training";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "HerHaven: programmes for women who build",
  description: "HerHaven mentorship, leadership, membership and workshop programmes led by Thelma Benson. See open cohorts and apply in a few minutes.",
  path: "/herhaven",
});
export const dynamic = "force-dynamic";

const steps = [
  { t: "Apply", d: "Answer a few questions. It takes about five minutes." },
  { t: "We read it", d: "A person reads every application, usually within 10 working days." },
  { t: "Decision", d: "You hear by email: accepted, waitlisted or not this time." },
  { t: "Begin", d: "Paid programmes confirm your place once the fee is paid." },
];

export default async function HerHavenPage() {
  let programmes: PublicProgramme[] = [];
  let demo = false;
  let unavailable = false;
  if (databaseConfigured()) programmes = await listPublicHerHaven().catch(() => ((unavailable = true), []));
  else if (demoAllowed()) {
    programmes = demoHerHaven;
    demo = true;
  }

  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "HerHaven", path: "/herhaven" }])} />
      <PageHero index="04" label="HerHaven" title={["A haven for women ", { em: "who build." }]}
        intro="Mentorship, leadership and membership programmes, plus the annual HerHaven Conference. Apply for a place; a person reads every application."
        cues={steps.map((s) => ({ title: s.t, line: s.d }))} numbered cuesTitle="How applying works" />

      {picnicUpcoming() && (
        <section aria-labelledby="picnic-feature-title" className="container-x pb-[var(--section-y)]">
          <PicnicFeature />
        </section>
      )}

      <section aria-labelledby="open-title" className="container-x pb-[var(--section-y)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="open-title" className="text-h3">Open for applications</h2>
          {demo && <DemoLabel />}
        </div>
        {programmes.length === 0 ? (
          <p className="mt-6 rounded-media bg-porcelain p-8 text-grey-700">
            {unavailable ? "We could not load programmes just now. Refresh in a minute." : "No programmes are open right now. Follow Thelma on Instagram to hear when the next one opens."}
          </p>
        ) : (
          <ul className="mt-8 grid gap-6 lg:grid-cols-2">
            {programmes.map((p) => (
              <li key={p.cohortId} className="flex flex-col rounded-media bg-porcelain p-7 md:p-9">
                <p className="eyebrow text-grey-500">{KIND_LABEL[p.kind]} · {p.cohortName}</p>
                <h3 className="mt-3 font-display text-[1.75rem] leading-tight">{p.title}</h3>
                {p.summary && <p className="mt-3 text-grey-700">{p.summary}</p>}
                <dl className="mt-6 grid grid-cols-2 gap-4 border-t hairline pt-6 text-small">
                  <div><dt className="text-grey-500">Dates</dt><dd className="mt-1 font-semibold">{p.startsOn === p.endsOn ? formatDay(p.startsOn) : `${formatDay(p.startsOn)} to ${formatDay(p.endsOn)}`}</dd></div>
                  <div><dt className="text-grey-500">Fee</dt><dd className="tabular mt-1 font-semibold">{feeLabel(p.feeKobo)}</dd></div>
                  {p.schedule && <div><dt className="text-grey-500">When</dt><dd className="mt-1 font-semibold">{p.schedule}</dd></div>}
                  {p.location && <div><dt className="text-grey-500">Where</dt><dd className="mt-1 font-semibold">{p.location}</dd></div>}
                </dl>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-7">
                  <p className="text-small font-semibold">{p.placesLeft === 0 ? "All places offered: apply for the waitlist" : `${p.placesLeft} ${p.placesLeft === 1 ? "place" : "places"}`}</p>
                  <Link href={`/herhaven/apply/${p.cohortId}`} className={buttonClass("primary", "md")}>
                    Apply<span className="sr-only"> to {p.title}</span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="conf-title" className="container-x pb-[var(--section-y)]">
        <div className="relative overflow-hidden rounded-media bg-burgundy-900 p-8 text-white md:p-14">
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-20 size-96 rounded-full bg-burgundy-700/60 blur-3xl" />
          <div className="relative max-w-2xl">
            <p className="eyebrow text-pink-100">Once a year</p>
            <h2 id="conf-title" className="mt-3 font-display text-[2.25rem] leading-[1.05] tracking-[-0.02em] md:text-[3.5rem]">
              The HerHaven <em className="serif-em text-pink-300">Conference.</em>
            </h2>
            <p className="mt-4 text-pink-100">A day of talks, workshops and honest conversations. Dates, venue and tickets live on one page that always shows the next edition.</p>
            <Link href="/herhaven/conference" className={buttonClass("inverse", "md", "mt-7")}>See dates and tickets</Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" className="container-x pb-[var(--section-y-lg)]">
        <h2 id="how-title" className="text-h3">How applying works</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.t} className="rounded-media bg-white p-6 ring-1 ring-grey-200">
              <p className="tabular text-small font-semibold text-burgundy-700">0{i + 1}</p>
              <p className="mt-3 font-semibold">{s.t}</p>
              <p className="mt-1 text-small text-grey-700">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
