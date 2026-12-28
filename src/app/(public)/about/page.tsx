import { PortraitSlot } from "@/components/public/art";
import { JsonLd } from "@/components/public/json-ld";
import { ButtonLink } from "@/components/ui/button";
import { DemoLabel, SectionLabel } from "@/components/ui/labels";
import { SplitWords } from "@/components/motion/split-words";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About Thelma Benson",
  description: "Meet Thelma Benson: entrepreneur, speaker and host from Calabar, Nigeria, and the founder behind the ThelmaSays businesses.",
  path: "/about",
});

const values = [
  { k: "Standards", v: "The small details are the work. Guests notice them, even when they cannot name them." },
  { k: "Warmth", v: "People remember how you made them feel. Every room, every client, every candidate." },
  { k: "Follow-through", v: "If Thelma says it, it gets done. That promise is the brand." },
];

const timeline = ["First business", "First stage", "HerHaven begins", "Today"];

export default function AboutPage() {
  return (
    <>
      <JsonLd
        data={[
          ld.person(),
          ld.breadcrumbs([
            { name: "Home", path: "/" },
            { name: "About", path: "/about" },
          ]),
        ]}
      />
      {/* One screen: who she is on the left, her portrait on the right. The H1 is in first paint (the split animates transform only). */}
      <section aria-labelledby="about-title" className="container-x pt-8 pb-[var(--section-y)] md:pt-12">
        <div className="about-hero grid items-center gap-x-10 gap-y-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SectionLabel>About</SectionLabel>
            <SplitWords as="h1" id="about-title" mode="intro" className="mt-6 max-w-[14ch] text-display text-balance text-grey-950" parts={["The woman behind ", { em: "the word." }]} />
            <p className="intro-rise mt-8 max-w-[34rem] text-lead text-pretty text-grey-950">
              Thelma Benson builds businesses that look after people: the client who books a clean, the organiser who books a host, the woman who
              joins HerHaven looking for a way forward.
            </p>
            <p className="intro-rise mt-5 max-w-[34rem] text-small text-pretty text-grey-500">
              This biography is a draft for Thelma&apos;s review. Her approved short and long bios will replace it before launch.
            </p>
            <div className="intro-rise mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/work-with-thelma" size="lg" arrow>
                Work with Thelma
              </ButtonLink>
              <ButtonLink href="/contact?need=press" size="lg" variant="secondary">
                Request the press kit
              </ButtonLink>
            </div>
          </div>

          <figure className="relative mx-auto w-full max-w-[22rem] md:max-w-[26rem] lg:col-span-5 lg:mr-0">
            <div aria-hidden="true" className="absolute top-10 right-6 -bottom-6 -left-6 rounded-t-pill rounded-b-media bg-pink-50" />
            <div className="about-portrait relative aspect-[4/5] overflow-hidden rounded-t-pill rounded-b-media shadow-overlay">
              <PortraitSlot name="about-1" fallback="hero" alt="Portrait of Thelma Benson" tint="pink" variant="arch" focus="50% 20%" priority sizes="(min-width: 1024px) 26rem, 22rem" />
            </div>
            <figcaption className="absolute -bottom-5 left-4 rounded-[1.25rem] bg-white/90 px-5 py-3 shadow-overlay ring-1 ring-grey-200 backdrop-blur-md md:-left-8">
              <span className="block text-[1.0625rem] font-semibold tracking-[-0.02em] text-grey-950">Thelma Benson</span>
              <span className="block text-small text-grey-700">Entrepreneur, speaker and host in Calabar</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section aria-labelledby="values-title" className="section-y-lg bg-porcelain">
        <div className="container-x">
          <SectionLabel index="02">What she stands for</SectionLabel>
          <SplitWords as="h2" id="values-title" className="mt-6 text-h1" parts={["Three ", { em: "promises." }]} />
          <dl className="mt-14 grid gap-4 md:grid-cols-3 md:gap-6">
            {values.map((x, i) => (
              <div key={x.k} className="flex flex-col rounded-card bg-white p-8 ring-1 ring-grey-200 md:p-10" data-reveal style={{ ["--i" as string]: i }}>
                <dt className="text-h3">{x.k}</dt>
                <dd className="mt-3 text-pretty text-grey-700">{x.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="career-title" className="section-y-lg">
        <div className="container-x grid-12 gap-y-12">
          <div className="col-span-12 md:col-span-4">
            <SectionLabel index="03">Career</SectionLabel>
            <h2 id="career-title" className="mt-6 text-h1">
              The <em className="serif-em">path</em> so far
            </h2>
            <DemoLabel className="mt-6" />
          </div>
          <ol className="col-span-12 md:col-span-7 md:col-start-6">
            {timeline.map((t, i) => (
              <li key={t} className="grid grid-cols-[4rem_1fr] gap-6 border-t hairline py-8" data-reveal style={{ ["--i" as string]: i }}>
                <span className="tabular font-display text-[1.25rem] text-burgundy-700">Year</span>
                <div>
                  <h3 className="text-h3">{t}</h3>
                  <p className="mt-2 text-grey-500">Milestone details to come from Thelma.</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-label="Second portrait" className="pb-[var(--section-y-lg)]">
        <div className="container-x">
          <div data-image-reveal className="aspect-[16/9] overflow-hidden rounded-media">
            <PortraitSlot name="about-2" alt="Thelma Benson speaking on stage" tint="burgundy" variant="orb" sizes="100vw" />
          </div>
        </div>
      </section>
    </>
  );
}
