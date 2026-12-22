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
export const dynamic = "force-dynamic";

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
      />
      <StackedServices services={personalServices} />
      {portfolio.length > 0 && <section className="container-x pb-[var(--section-y)]" aria-labelledby="portfolio-title">
        <h2 id="portfolio-title" className="font-display text-h3">Selected work</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">{portfolio.map((item) => <article key={item.reference} className="rounded-panel bg-grey-100 p-6">
          <p className="text-micro font-semibold uppercase tracking-wider text-burgundy-700">{item.unit.replaceAll("_"," ")}</p>
          <h3 className="mt-2 font-display text-h4">{item.title}</h3>
          <p className="mt-2 text-grey-700">{item.summary}</p>
        </article>)}</div>
      </section>}
      <section className="container-x pb-[var(--section-y)]">
        <div className="rounded-card bg-grey-100 p-6 md:p-10">
          <h2 className="font-display text-h3">For organisers and media</h2>
          <p className="mt-3 max-w-xl text-grey-700">Find Thelma&apos;s biography, headshots and speaking topics in one place.</p>
          <ButtonLink href="/work-with-thelma/press-kit" className="mt-5">Open press kit</ButtonLink>
        </div>
      </section>
    </>
  );
}
