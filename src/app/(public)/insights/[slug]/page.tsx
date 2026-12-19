import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { ArticleBody, ArticleCardView, ArticleCover, ArticleMeta } from "@/components/public/articles";
import { JsonLd } from "@/components/public/json-ld";
import { SubscribeForm } from "@/components/public/subscribe-form";
import { DemoLabel } from "@/components/ui/labels";
import { loadArticle, loadArticles } from "@/domain/cms/public-articles";
import { clip } from "@/lib/article-body";
import { absoluteUrl } from "@/lib/site";
import { ld, pageMetadata } from "@/lib/seo";

/** WEB-014: rendered on first visit, then served from cache. Publishing and edits refresh the page at once. */
export const revalidate = 3600;
export function generateStaticParams() {
  return [];
}

const load = cache(async (slug: string) => loadArticle(slug));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(slug).catch(() => null);
  if (r?.kind !== "article") return { title: "Article not found", robots: { index: false } };
  const a = r.article;
  const meta = pageMetadata({
    title: a.seoTitle || a.title,
    description: clip(a.seoDescription || a.excerpt || a.title),
    path: `/insights/${a.slug}`,
    noindex: r.demo,
  });
  const images = a.coverUrl ? [{ url: absoluteUrl(a.coverUrl), alt: a.coverAlt }] : undefined;
  return {
    ...meta,
    openGraph: { ...meta.openGraph, type: "article", publishedTime: a.publishedAt.toISOString(), modifiedTime: a.updatedAt.toISOString(), ...(images ? { images } : {}) },
    ...(images ? { twitter: { ...meta.twitter, images: images.map((i) => i.url) } } : {}),
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await load(slug);
  if (r.kind === "redirect") permanentRedirect(r.to);
  if (r.kind === "missing") notFound();
  const { article: a, demo } = r;
  const more = (await loadArticles({ limit: 4 }).catch(() => null))?.articles.filter((x) => x.slug !== a.slug).slice(0, 3) ?? [];

  return (
    <>
      {!demo && (
        <JsonLd data={[
          ld.article({ title: a.title, description: clip(a.seoDescription || a.excerpt || a.title), path: `/insights/${a.slug}`, image: a.coverUrl, publishedAt: a.publishedAt, updatedAt: a.updatedAt, author: a.author }),
          ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Insights", path: "/insights" }, { name: a.title, path: `/insights/${a.slug}` }]),
        ]} />
      )}
      <article className="pt-10 pb-[var(--section-y)] md:pt-16">
        <header className="container-x">
          <div className="mx-auto max-w-[48rem]">
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/insights" className="inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">Insights</Link>
              {demo && <DemoLabel />}
            </div>
            <h1 className="mt-4 font-display text-[2.5rem] leading-[1.04] tracking-[-0.025em] text-grey-950 md:text-[4rem]">{a.title}</h1>
            {a.excerpt && <p className="mt-6 text-lead text-grey-700">{a.excerpt}</p>}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t hairline pt-5">
              <p className="text-small"><span className="text-grey-500">By </span><span className="font-semibold text-grey-950">{a.author}</span></p>
              <ArticleMeta article={a} />
            </div>
          </div>
          <ArticleCover article={a} priority sizes="(min-width: 1280px) 1200px, 100vw" className="mx-auto mt-10 aspect-[16/9] max-w-[75rem]" />
        </header>
        <div className="container-x mt-14">
          <ArticleBody body={a.body} className="mx-auto max-w-[42rem]" />
          <div className="mx-auto mt-16 max-w-[42rem] rounded-media bg-pink-50 p-8">
            <h2 className="text-h3 text-grey-950">Letters from <em className="serif-em">Thelma</em></h2>
            <p className="mt-2 mb-6 text-grey-700">One useful email a month. No noise. Leave any time.</p>
            <SubscribeForm />
          </div>
        </div>
      </article>

      {more.length > 0 && (
        <section aria-labelledby="more-title" className="section-y-lg border-t hairline">
          <div className="container-x">
            <h2 id="more-title" className="text-h2">More <em className="serif-em">insights</em></h2>
            <ul className="mt-12 grid gap-x-8 gap-y-14 md:grid-cols-3">
              {more.map((m, i) => <li key={m.slug}><ArticleCardView article={m} index={i} /></li>)}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
