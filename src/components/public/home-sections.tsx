import Link from "next/link";
import { demoInsights, demoStats, demoTestimonials, demoWork } from "@/content/demo";
import { DemoLabel, SectionLabel, Tag } from "@/components/ui/labels";
import { ButtonLink } from "@/components/ui/button";
import { SplitWords } from "@/components/motion/split-words";
import { CountUp } from "@/components/motion/count-up";
import { AbstractArt } from "./art";
import { SubscribeForm } from "./subscribe-form";

export function FeaturedWork() {
  const [, ...rest] = demoWork;
  return (
    <section aria-labelledby="work-title" className="section-y-lg bg-porcelain">
      <div className="container-x">
        <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="02">Featured work</SectionLabel>
            <SplitWords as="h2" id="work-title" className="mt-6 text-h1" parts={["Rooms she has ", { em: "held." }]} />
          </div>
          <DemoLabel />
        </div>
        <div className="grid-12 gap-y-10">
          <figure className="col-span-12 md:col-span-7">
            {/* Real item: Thelma on Unical Radio International. Lazy so it never costs the first load. */}
            <div data-image-reveal className="aspect-video overflow-hidden rounded-media bg-grey-950">
              <iframe
                src="https://www.youtube-nocookie.com/embed/RK5SynzkE00"
                title="Friday Turnup with Thelma Benson on Unical Radio International"
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
            <figcaption className="mt-5 flex items-baseline justify-between gap-6 border-t hairline pt-4">
              <span className="font-display text-h3">Friday Turnup</span>
              <span className="text-small text-grey-500">Broadcast · Unical Radio International</span>
            </figcaption>
          </figure>
          <div className="col-span-12 flex flex-col gap-10 md:col-span-4 md:col-start-9 md:pt-24">
            {rest.map((w, i) => (
              <figure key={w.title}>
                <div data-image-reveal className="aspect-[4/3] overflow-hidden rounded-media">
                  <AbstractArt tint={w.tint} variant={i ? "bands" : "arch"} />
                </div>
                <figcaption className="mt-4 flex items-baseline justify-between gap-4 border-t hairline pt-3">
                  <span className="font-display text-[1.25rem] leading-snug">{w.title}</span>
                  <span className="tabular text-micro text-grey-500">0{i + 2}</span>
                </figcaption>
                <p className="mt-1 text-small text-grey-500">{w.meta}</p>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** PRD: hidden when there is no upcoming item. Staging shows a demo intake so the layout can be reviewed. */
export function Upcoming() {
  return (
    <section aria-labelledby="upcoming-title" className="section-y">
      <div className="container-x">
        <div className="grid-12 items-center gap-y-8 rounded-media bg-pink-50 p-8 md:p-14">
          <div className="col-span-12 md:col-span-2">
            <p className="eyebrow text-burgundy-700">Next up</p>
          </div>
          <div className="col-span-12 md:col-span-6">
            <h2 id="upcoming-title" className="text-h2" data-reveal>
              HerHaven Mentorship: <em className="serif-em">next intake</em>
            </h2>
            <p className="mt-3 text-grey-700" data-reveal style={{ ["--i" as string]: 1 }}>
              Dates are being set now. Leave your email and you will hear first.
            </p>
            <DemoLabel className="mt-4" />
          </div>
          <div className="col-span-12 md:col-span-4 md:justify-self-end">
            <ButtonLink href="/herhaven" size="lg" variant="secondary" arrow>
              Get intake updates
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Stats() {
  return (
    <section aria-labelledby="stats-title" className="on-dark section-y-lg bg-burgundy-900 text-white">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="03" tone="dark">
              In numbers
            </SectionLabel>
            <SplitWords as="h2" id="stats-title" className="mt-6 max-w-[16ch] text-h1" parts={["Quiet work, ", { em: "loud" }, " results."]} />
          </div>
          <DemoLabel tone="dark" />
        </div>
        <dl className="mt-16 grid grid-cols-1 border-t border-white/15 sm:grid-cols-2 lg:grid-cols-4">
          {demoStats.map((s, i) => (
            <div key={s.label} className="flex flex-col-reverse gap-3 border-b border-white/15 py-8 sm:pr-8 lg:border-b-0 lg:border-r lg:last:border-r-0 lg:[&:not(:first-child)]:pl-8" data-reveal style={{ ["--i" as string]: i }}>
              <dt className="text-small text-pink-100">
                {s.label}
                {!s.real && <span className="ml-2 text-pink-300">(demo)</span>}
              </dt>
              <dd className="font-display text-[clamp(3.5rem,2.5rem+3vw,6rem)] leading-none text-white">
                <CountUp value={s.value} suffix={s.suffix} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Testimonials() {
  return (
    <section aria-labelledby="voices-title" className="section-y-lg">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="04">Kind words</SectionLabel>
            <SplitWords as="h2" id="voices-title" className="mt-6 text-h1" parts={["In their ", { em: "words." }]} />
          </div>
          <DemoLabel />
        </div>
        <ul className="mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
          {demoTestimonials.map((t, i) => (
            <li key={t.role} data-reveal style={{ ["--i" as string]: i }}>
              <figure className="flex h-full flex-col justify-between gap-8 border-t border-burgundy-700 pt-8">
                <blockquote className="font-display text-[1.5rem] leading-snug text-grey-950">
                  <span aria-hidden="true" className="mb-2 block font-display text-[3rem] leading-none text-pink-500">
                    “
                  </span>
                  {t.quote}
                </blockquote>
                <figcaption className="text-small">
                  <span className="block font-semibold text-grey-950">{t.who}</span>
                  <span className="text-grey-500">{t.role}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Insights() {
  return (
    <section aria-labelledby="insights-title" className="section-y-lg border-t hairline">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="05">Insights</SectionLabel>
            <SplitWords as="h2" id="insights-title" className="mt-6 text-h1" parts={["Notes from ", { em: "the work." }]} />
          </div>
          <DemoLabel />
        </div>
        <ul className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {demoInsights.map((a, i) => (
            <li key={a.title} data-reveal style={{ ["--i" as string]: i }}>
              <Link href="/insights" className="group block">
                <div className="aspect-[4/3] overflow-hidden rounded-media">
                  <AbstractArt tint={(["porcelain", "blush", "pink"] as const)[i] ?? "pink"} variant={(["bands", "arch", "orb"] as const)[i] ?? "arch"} className="transition-transform duration-[800ms] ease-out group-hover:scale-[1.04]" />
                </div>
                <div className="mt-5 flex items-center gap-3 text-small text-grey-500">
                  <Tag>{a.tag}</Tag>
                  <span>{a.read}</span>
                </div>
                <h3 className="mt-3 text-h3 text-grey-950 transition-colors group-hover:text-burgundy-700">{a.title}</h3>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-20 grid-12 items-center gap-y-8 border-t hairline pt-14">
          <div className="col-span-12 md:col-span-5">
            <h3 className="text-h2">
              Letters from <em className="serif-em">Thelma</em>
            </h3>
            <p className="mt-3 text-grey-700">One useful email a month. No noise. Leave any time.</p>
          </div>
          <div className="col-span-12 md:col-span-6 md:col-start-7">
            <SubscribeForm />
          </div>
        </div>
      </div>
    </section>
  );
}
