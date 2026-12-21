import { notFound } from "next/navigation";
import { cache } from "react";
import { JsonLd } from "@/components/public/json-ld";
import { PageBlocks, type EventItem } from "@/components/public/page-blocks";
import { loadPublicPage } from "@/domain/cms/pages";
import { listPublicEvents } from "@/domain/evt/tickets";
import { PAGE_SLUG } from "@/domain/cms/blocks";
import { ld, pageMetadata } from "@/lib/seo";

/** WEB-001: pages built in Admin, Content, Pages. Rendered on first visit, refreshed on publish. */
export const revalidate = 600;
export const generateStaticParams = () => [];

const load = cache(async (slug: string) => (PAGE_SLUG.test(slug) ? loadPublicPage(slug) : null));

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const p = await load(page);
  if (!p) return {};
  const hero = p.blocks.find((b) => b.type === "hero");
  const fallback = hero?.type === "hero" && hero.intro ? hero.intro : `${p.title}, from ThelmaSays.`;
  return pageMetadata({ title: p.seoTitle || p.title, description: (p.seoDescription || fallback).slice(0, 159), path: `/${p.slug}` });
}

export default async function BuiltPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const p = await load(page);
  if (!p) notFound();
  let events: EventItem[] | null = null;
  if (p.blocks.some((b) => b.type === "event_list")) {
    events = await listPublicEvents().catch(() => []);
  }
  const startsWithHero = p.blocks[0]?.type === "hero";
  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: p.title, path: `/${p.slug}` }])} />
      {!startsWithHero && (
        <div className="container-x pt-10 md:pt-20">
          <h1 className="max-w-[20ch] text-display text-grey-950">{p.title}</h1>
        </div>
      )}
      <PageBlocks blocks={p.blocks} events={events} />
    </>
  );
}
