import { PageHero } from "@/components/public/page-hero";
import { AbstractArt } from "@/components/public/art";
import { JsonLd } from "@/components/public/json-ld";
import { ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/labels";
import { CLEANING_SERVICES } from "@/domain/ops/cleaning-options";
import { demoServiceAreas } from "@/content/demo";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Crystal Clean: cleaning services in Calabar",
  description: "Home, deep, office and post-construction cleaning in Calabar. Request in two minutes, get a clear quote, pay a deposit safely.",
  path: "/services/crystal-clean",
});

const steps = [
  { t: "Request", d: "Tell us the space and the day. Two minutes, from your phone." },
  { t: "Quote", d: "A manager sends a clear quote. Accept it on your status page." },
  { t: "Confirm", d: "Pay the deposit by bank transfer or card. Your booking is confirmed." },
  { t: "Shine", d: "Our team arrives in your time window and finishes with photos." },
];

export default function CrystalCleanPage() {
  return (
    <>
      <JsonLd data={[ld.localBusiness(), ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }, { name: "Crystal Clean", path: "/services/crystal-clean" }])]} />
      <PageHero index="01" label="Crystal Clean" title={["Walk in. ", { em: "Breathe out." }]} intro="Cleaning for homes, offices and freshly built spaces in Calabar, held to Thelma's standard."
        cues={steps.map((s) => ({ title: s.t, line: s.d }))} numbered cuesTitle="How a clean is booked">
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/services/crystal-clean/request" size="lg" variant="inverse" arrow>
            Request a clean
          </ButtonLink>
        </div>
      </PageHero>

      <section aria-labelledby="cc-services" className="section-y bg-porcelain">
        <div className="container-x">
          <SectionLabel index="02">What we clean</SectionLabel>
          <h2 id="cc-services" className="mt-6 text-h1">Four kinds of <em className="serif-em">clean.</em></h2>
          <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CLEANING_SERVICES.map((s, i) => (
              <li key={s.value} className="flex flex-col rounded-card bg-white p-6" data-reveal style={{ ["--i" as string]: i }}>
                <div className="mb-6 aspect-square overflow-hidden rounded-card">
                  <AbstractArt tint={(["pink", "blush", "porcelain", "rose"] as const)[i] ?? "pink"} variant={(["arch", "orb", "bands", "arch"] as const)[i] ?? "arch"} />
                </div>
                <h3 className="text-h3">{s.title}</h3>
                <p className="mt-2 text-small text-grey-700">{s.description}</p>
                <p className="mt-auto pt-6 text-small font-semibold text-burgundy-700">Request a quote</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="cc-how" className="section-y-lg">
        <div className="container-x grid-12 gap-y-12">
          <div className="col-span-12 md:col-span-4">
            <SectionLabel index="03">How it works</SectionLabel>
            <h2 id="cc-how" className="mt-6 text-h1">No DMs. <em className="serif-em">No guessing.</em></h2>
          </div>
          <ol className="col-span-12 md:col-span-7 md:col-start-6">
            {steps.map((s, i) => (
              <li key={s.t} className="grid grid-cols-[3rem_1fr] gap-6 border-t hairline py-7" data-reveal style={{ ["--i" as string]: i }}>
                <span className="tabular font-display text-h3 text-burgundy-700">0{i + 1}</span>
                <div>
                  <h3 className="text-h3">{s.t}</h3>
                  <p className="mt-1 text-grey-700">{s.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="cc-areas" className="container-x pb-[var(--section-y)]">
        <div className="on-dark relative flex flex-col gap-10 overflow-hidden rounded-media bg-burgundy-900 p-8 text-white md:flex-row md:items-end md:justify-between md:p-14" data-reveal>
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-20 size-96 rounded-full bg-burgundy-700/60 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/3 size-80 rounded-full bg-pink-500/20 blur-3xl" />
          <div className="relative">
            <p className="eyebrow text-pink-300">Where we work</p>
            <h2 id="cc-areas" className="mt-4 text-h2">Across Calabar, and asking beyond.</h2>
            <p className="mt-4 max-w-md text-pink-100">
              {demoServiceAreas.join(", ")}. Outside these areas? Request anyway and we will confirm in your quote.
            </p>
          </div>
          <ButtonLink href="/services/crystal-clean/request" variant="inverse" size="lg" arrow className="relative">
            Request a clean
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
