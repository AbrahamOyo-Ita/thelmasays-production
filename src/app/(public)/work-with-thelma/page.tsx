import { AbstractArt } from "@/components/public/abstract-art";
import { PageHero } from "@/components/public/page-hero";
import { StackedServices } from "@/components/public/stacked-services";
import { JsonLd } from "@/components/public/json-ld";
import { loadServiceCards } from "@/domain/cms/site-content";
import { ld, pageMetadata } from "@/lib/seo";
import { ButtonLink } from "@/components/ui/button";
import { databaseConfigured, withTx } from "@/lib/db/server";

export const metadata = pageMetadata({
  title: "Work with Thelma",
  description: "Book Thelma Benson as a keynote speaker, event host or coach, or commission ThelmaSays Productions. Request a quote today.",
  path: "/work-with-thelma",
});

/** Rendered per request: the portfolio is consent-gated, so a withdrawn consent must disappear at once (Phase B). Cards and prices come from WEB-005. */
/** Served from cache and refreshed at most a minute later; checkout always re-checks stock on the server (D-067). */
export const revalidate = 60;

export default async function WorkWithThelmaPage() {
  const personalServices = await loadServiceCards();
  const portfolio = databaseConfigured() ? await withTx({ kind: "anon" }, async (tx) => {
    const engagements = await tx.query<{ reference: string; unit: string; title: string; summary: string }>(
      "select reference,unit,title,summary from core.fn_public_engagement_portfolio() limit 6");
    const productions = await tx.query<{ reference: string; title: string; summary: string }>(
      "select reference,title,summary from core.fn_public_production_portfolio() limit 6");
    return [...engagements.rows, ...productions.rows.map((p) => ({ ...p, unit: "productions" }))];
  }) : [];
  return (
    <>
      <JsonLd
        data={[
          ...personalServices.map((s) =>
            ld.service({ name: `${s.name} with Thelma Benson`, description: s.promise, path: `/work-with-thelma#${s.id}`, serviceType: s.name }),
          ),
          ld.breadcrumbs([
            { name: "Home", path: "/" },
            { name: "Work with Thelma", path: "/work-with-thelma" },
          ]),
        ]}
      />
      <PageHero
        index="01"
        label="Work with Thelma"
        title={["Bring Thelma ", { em: "into the room." }]}
        intro="Four ways to work with her directly. Every engagement starts with a short request, then a clear quote. No back and forth in the DMs."
        portrait={{ name: "hero", alt: "Thelma Benson", focus: "50% 18%" }}
        cues={personalServices.map((s) => ({ title: s.name, href: `#${s.id}` }))}
        cuesTitle="Ways to work with her"
      />
      <StackedServices services={personalServices} />
      {portfolio.length > 0 && <section className="container-x pb-[var(--section-y)]" aria-labelledby="portfolio-title">
        <h2 id="portfolio-title" className="font-display text-h3">Selected work</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">{portfolio.map((item) => <article key={item.reference} className="rounded-panel bg-grey-100 p-6">
          <p className="text-micro font-semibold text-burgundy-700">{item.unit.replaceAll("_"," ")}</p>
          <h3 className="mt-2 font-display text-h3">{item.title}</h3>
          <p className="mt-2 text-grey-700">{item.summary}</p>
        </article>)}</div>
      </section>}
      <section className="container-x pb-[var(--section-y)]">
        <div className="relative grid items-center gap-8 overflow-hidden rounded-media bg-pink-50 px-[var(--panel-pad-x)] py-10 md:grid-cols-[minmax(0,1fr)_auto] md:py-14" data-reveal>
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -bottom-32 size-96 rounded-full bg-pink-100 blur-3xl" />
          <div className="relative">
            <p className="eyebrow text-burgundy-700">Press kit</p>
            <h2 className="mt-3 font-display text-h2">For organisers <em className="serif-em">and media.</em></h2>
            <p className="mt-4 max-w-xl text-grey-700">Find Thelma&apos;s biography, headshots and speaking topics in one place.</p>
          </div>
          <div className="relative flex items-center gap-6">
            <div aria-hidden="true" className="hidden h-36 w-28 overflow-hidden rounded-t-pill rounded-b-card shadow-overlay lg:block">
              <AbstractArt tint="rose" variant="arch" />
            </div>
            <ButtonLink href="/work-with-thelma/press-kit" size="lg" arrow>Open press kit</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
