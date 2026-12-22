import Link from "next/link";
import { ArticleCardView } from "@/components/public/articles";
import { JsonLd } from "@/components/public/json-ld";
import { SplitWords } from "@/components/motion/split-words";
import { SubscribeForm } from "@/components/public/subscribe-form";
import { DemoLabel, SectionLabel } from "@/components/ui/labels";
import { TOPICS, TOPIC_LABEL } from "@/domain/cms/articles";
import { isTopic, loadArticles } from "@/domain/cms/public-articles";
import { cn } from "@/lib/cn";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Insights",
  description: "Articles from ThelmaSays on events, hiring, leadership and running a business in Nigeria.",
  path: "/insights",
});

/** WEB-002, WEB-014: published articles from the CMS, newest first, with a topic filter. */
export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const t = (await searchParams).topic;
  const topic = isTopic(t) ? t : null;
  const { articles, demo, unavailable } = await loadArticles({ topic, limit: 48 });
  const [lead, ...rest] = articles;
  const used = new Set(articles.map((a) => a.topic));

  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Insights", path: "/insights" }])} />
      <section className="pt-10 pb-12 md:pt-20 md:pb-16">
        <div className="container-x">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <SectionLabel index="05">Insights</SectionLabel>
            {demo && <DemoLabel />}
          </div>
          <SplitWords as="h1" mode="intro" className="mt-8 max-w-[16ch] text-display text-grey-950" parts={["Notes from ", { em: "the work." }]} />
          <p className="intro-rise mt-8 max-w-[38rem] text-lead text-grey-700">Practical articles on events, hiring, leadership and business, written from experience.</p>
          <nav aria-label="Topics" className="mt-10 flex flex-wrap gap-2">
            {[null, ...TOPICS.filter((x) => used.has(x) || x === topic)].map((x) => (
              <Link key={x ?? "all"} href={x ? `/insights?topic=${x}` : "/insights"} aria-current={x === topic ? "page" : undefined}
                className={cn("inline-flex min-h-11 items-center rounded-pill px-5 text-small font-semibold ring-1 transition-colors",
                  x === topic ? "bg-burgundy-700 text-white ring-burgundy-700" : "bg-white text-grey-700 ring-grey-200 hover:ring-burgundy-700")}>
                {x ? TOPIC_LABEL[x] : "All"}
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <section aria-label="Articles" className="container-x pb-[var(--section-y)]">
        {unavailable ? (
          <p role="status" className="rounded-media bg-porcelain p-8 text-grey-700">Articles cannot load right now. Try again in a minute.</p>
        ) : !lead ? (
          <div className="rounded-media bg-porcelain p-10">
            <p className="text-h3 text-grey-950">{topic ? `No ${TOPIC_LABEL[topic].toLowerCase()} articles yet.` : "The first articles are on their way."}</p>
            <p className="mt-3 text-grey-700">Subscribe below and they come straight to your inbox.</p>
            {topic && <Link href="/insights" className="mt-6 inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">See all articles</Link>}
          </div>
        ) : (
          <>
            <ArticleCardView article={lead} large />
            {rest.length > 0 && (
              <ul className="mt-20 grid gap-x-8 gap-y-16 border-t hairline pt-16 md:grid-cols-2 lg:grid-cols-3">
                {rest.map((a, i) => <li key={a.slug}><ArticleCardView article={a} index={i} /></li>)}
              </ul>
            )}
          </>
        )}

        <div className="mt-24 grid-12 items-center gap-y-8 border-t hairline pt-14">
          <div className="col-span-12 md:col-span-5">
            <h2 className="text-h2">Letters from <em className="serif-em">Thelma</em></h2>
            <p className="mt-3 text-grey-700">One useful email a month. No noise. Leave any time.</p>
          </div>
          <div className="col-span-12 md:col-span-6 md:col-start-7"><SubscribeForm /></div>
        </div>
      </section>
    </>
  );
}
