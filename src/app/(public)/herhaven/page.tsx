import Link from "@/components/ui/link";
import { JsonLd } from "@/components/public/json-ld";
import { PageHero } from "@/components/public/page-hero";
import type { WheelItem } from "@/components/public/cue-wheel";
import { PicnicFeature, picnicUpcoming } from "@/components/public/picnic/feature";
import { Arrow, buttonClass } from "@/components/ui/button";
import { DemoLabel } from "@/components/ui/labels";
import { demoHerHaven } from "@/content/demo-herhaven";
import { KIND_LABEL, listPublicHerHaven, type PublicProgramme } from "@/domain/ops/herhaven";
import { feeLabel, formatDay } from "@/domain/ops/training";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "HerHaven: programmes for women who build",
  description:
    "HerHaven mentorship, leadership, membership and workshop programmes led by Thelma Benson. See open cohorts and apply in a few minutes.",
  path: "/herhaven",
});
/** Served from cache and refreshed at most a minute later; checkout always re-checks stock on the server (D-067). */
export const revalidate = 60;

const steps = [
  { t: "Apply", d: "Answer a few questions. It takes about five minutes.", when: "About 5 minutes" },
  {
    t: "We read it",
    d: "A person reads every application, usually within 10 working days.",
    when: "Within 10 working days",
  },
  { t: "Decision", d: "You hear by email: accepted, waitlisted or not this time.", when: "By email" },
  { t: "Begin", d: "Paid programmes confirm your place once the fee is paid.", when: "Your place is yours" },
];

/** What HerHaven offers, for the hero wheel. The steps to apply live in their own section below. */
const offers: WheelItem[] = [
  { title: "Mentorship programmes", icon: "mentor" },
  { title: "Leadership programmes", icon: "lead" },
  { title: "Membership", icon: "member" },
  { title: "Workshops", icon: "workshop" },
  { title: "The HerHaven Conference", icon: "stage" },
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
      <JsonLd
        data={ld.breadcrumbs([
          { name: "Home", path: "/" },
          { name: "HerHaven", path: "/herhaven" },
        ])}
      />
      <PageHero
        index="04"
        label="HerHaven"
        title={["A haven for women ", { em: "who build." }]}
        intro="Mentorship, leadership and membership programmes, plus the annual HerHaven Conference. Apply for a place; a person reads every application."
        wheel={picnicUpcoming() ? [...offers.slice(0, 4), { title: "Vision Board Picnic", icon: "picnic" }, offers[4]!] : offers}
        cuesTitle="What HerHaven offers"
      />

      {picnicUpcoming() && (
        <section aria-labelledby="picnic-feature-title" className="container-x pb-[var(--section-y)]">
          <PicnicFeature />
        </section>
      )}

      <section aria-labelledby="open-title" className="container-x pb-[var(--section-y)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="open-title" className="scroll-mt-28 text-h3">
            Open for applications
          </h2>
          {demo && <DemoLabel />}
        </div>
        {programmes.length === 0 ? (
          <p className="mt-6 rounded-media bg-porcelain p-8 text-grey-700">
            {unavailable
              ? "We could not load programmes just now. Refresh in a minute."
              : "No programmes are open right now. Follow Thelma on Instagram to hear when the next one opens."}
          </p>
        ) : (
          <ul className="mt-8 grid gap-6 lg:grid-cols-2">
            {programmes.map((p) => (
              <li key={p.cohortId} className="flex flex-col rounded-media bg-porcelain p-7 md:p-9">
                <p className="eyebrow text-grey-500">
                  {KIND_LABEL[p.kind]} · {p.cohortName}
                </p>
                <h3 className="mt-3 font-display text-[1.75rem] leading-tight">{p.title}</h3>
                {p.summary && <p className="mt-3 text-grey-700">{p.summary}</p>}
                <dl className="mt-6 grid grid-cols-2 gap-4 border-t hairline pt-6 text-small">
                  <div>
                    <dt className="text-grey-500">Dates</dt>
                    <dd className="mt-1 font-semibold">
                      {p.startsOn === p.endsOn
                        ? formatDay(p.startsOn)
                        : `${formatDay(p.startsOn)} to ${formatDay(p.endsOn)}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-grey-500">Fee</dt>
                    <dd className="tabular mt-1 font-semibold">{feeLabel(p.feeKobo)}</dd>
                  </div>
                  {p.schedule && (
                    <div>
                      <dt className="text-grey-500">When</dt>
                      <dd className="mt-1 font-semibold">{p.schedule}</dd>
                    </div>
                  )}
                  {p.location && (
                    <div>
                      <dt className="text-grey-500">Where</dt>
                      <dd className="mt-1 font-semibold">{p.location}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-7">
                  <p className="text-small font-semibold">
                    {p.placesLeft === 0
                      ? "All places offered: apply for the waitlist"
                      : `${p.placesLeft} ${p.placesLeft === 1 ? "place" : "places"}`}
                  </p>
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
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 -right-20 size-96 rounded-full bg-burgundy-700/60 blur-3xl"
          />
          <div className="relative max-w-2xl">
            <p className="eyebrow text-pink-100">Once a year</p>
            <h2
              id="conf-title"
              className="mt-3 font-display text-[2.25rem] leading-[1.05] tracking-[-0.02em] md:text-[3.5rem]"
            >
              The HerHaven <em className="serif-em text-pink-300">Conference.</em>
            </h2>
            <p className="mt-4 text-pink-100">
              A day of talks, workshops and honest conversations. Dates, venue and tickets live on one page
              that always shows the next edition.
            </p>
            <Link href="/herhaven/conference" className={buttonClass("inverse", "md", "mt-7")}>
              See dates and tickets
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" className="container-x pb-[var(--section-y-lg)]">
        <div className="journey relative overflow-hidden rounded-[2rem] bg-pink-50 px-6 py-10 md:px-12 md:py-14">
          <span aria-hidden="true" className="journey-glow" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <h2 id="how-title" className="text-h2">
                How applying <em className="serif-em">works</em>
              </h2>
              <p className="mt-3 text-grey-700">Four steps, and a person reads every word you send.</p>
            </div>
            <a href="#open-title" className={buttonClass("primary", "md", undefined, true)}>
              <span>See open programmes</span>
              <Arrow />
            </a>
          </div>
          <div data-reveal="fade" className="journey-path relative mt-12 lg:mt-16">
            <span aria-hidden="true" className="journey-line" />
            <ol className="relative grid lg:grid-cols-4 lg:gap-6">
              {steps.map((s, i) => {
                const last = i === steps.length - 1;
                return (
                  <li
                    key={s.t}
                    className="journey-stop relative grid grid-cols-[3.5rem_1fr] gap-x-5 pb-10 last:pb-0 lg:block lg:pb-0"
                    style={{ ["--n" as string]: i }}
                  >
                    <span
                      aria-hidden="true"
                      className={`journey-node relative z-[1] grid size-14 place-items-center rounded-full font-serif text-[1.75rem] italic ${last ? "bg-burgundy-700 text-white shadow-[0_12px_28px_-10px_rgb(109_26_51/0.6)]" : "bg-white text-burgundy-700 ring-1 ring-pink-300"}`}
                    >
                      {i + 1}
                    </span>
                    <div className="lg:mt-7">
                      <p className="text-small font-semibold text-burgundy-700">
                        <span className="sr-only">Step {i + 1}: </span>
                        {s.when}
                      </p>
                      <h3 className="mt-1.5 text-[1.5rem] leading-tight font-semibold tracking-[-0.02em] text-grey-950">
                        {s.t}
                      </h3>
                      <p className="mt-2 max-w-[18rem] text-small text-grey-700">{s.d}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}
