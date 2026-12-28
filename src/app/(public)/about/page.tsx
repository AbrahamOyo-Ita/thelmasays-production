import { PageHero } from "@/components/public/page-hero";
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
      <PageHero index="01" label="About" title={["The woman behind ", { em: "the word." }]} />

      <section aria-label="Biography" className="pb-[var(--section-y-lg)]">
        <div className="container-x grid-12 gap-y-12">
          <div className="col-span-12 md:col-span-6">
            <div data-image-reveal className="aspect-[4/5] overflow-hidden rounded-media">
              <PortraitSlot name="about-1" fallback="hero" alt="Portrait of Thelma Benson" tint="pink" variant="arch" focus="50% 20%" />
            </div>
          </div>
          <div className="col-span-12 flex flex-col justify-end md:col-span-5 md:col-start-8">
            <p className="font-display text-h3 text-grey-950" data-reveal>
              Thelma Benson builds businesses that look after people: the client who books a clean, the organiser who books a
              host, the woman who joins HerHaven looking for a way forward.
            </p>
            <p className="mt-6 text-grey-700" data-reveal>
              This biography is a draft for Thelma&apos;s review. Her approved short and long bios will replace it before launch.
            </p>
            <div className="mt-10 flex flex-wrap gap-3" data-reveal>
              <ButtonLink href="/work-with-thelma" size="lg" arrow>
                Work with Thelma
              </ButtonLink>
              <ButtonLink href="/contact?need=press" size="lg" variant="secondary">
                Request the press kit
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="values-title" className="section-y-lg bg-porcelain">
        <div className="container-x">
          <SectionLabel index="02">What she stands for</SectionLabel>
          <SplitWords as="h2" id="values-title" className="mt-6 text-h1" parts={["Three ", { em: "promises." }]} />
          <dl className="mt-16 grid gap-10 md:grid-cols-3">
            {values.map((x, i) => (
              <div key={x.k} className="border-t border-burgundy-700 pt-6" data-reveal style={{ ["--i" as string]: i }}>
                <dt className="flex items-baseline gap-3 font-display text-h3">
                  <span className="tabular text-small text-burgundy-700">0{i + 1}</span>
                  {x.k}
                </dt>
                <dd className="mt-3 text-grey-700">{x.v}</dd>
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
