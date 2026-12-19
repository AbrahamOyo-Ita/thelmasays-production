import Image from "next/image";
import Link from "next/link";
import { AbstractArt } from "@/components/public/abstract-art";
import { Tag } from "@/components/ui/labels";
import type { ArticleCard } from "@/domain/cms/articles";
import { TOPIC_LABEL } from "@/domain/cms/topics";
import { parseBody, readingMinutes, type Inline } from "@/lib/article-body";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";

const ART = [
  { tint: "porcelain", variant: "bands" },
  { tint: "blush", variant: "arch" },
  { tint: "pink", variant: "orb" },
] as const;

/** Stable art per slug, so a card without a cover looks the same on every visit. */
function artFor(slug: string) {
  let n = 0;
  for (const ch of slug) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return ART[n % ART.length]!;
}

export function ArticleCover({ article, sizes, priority, className }: { article: Pick<ArticleCard, "slug" | "coverUrl" | "coverAlt">; sizes: string; priority?: boolean; className?: string }) {
  const art = artFor(article.slug);
  return (
    <div className={cn("relative overflow-hidden rounded-media bg-porcelain", className)}>
      {article.coverUrl ? (
        <Image src={article.coverUrl} alt={article.coverAlt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <AbstractArt tint={art.tint} variant={art.variant} />
      )}
    </div>
  );
}

export function ArticleMeta({ article, className }: { article: Pick<ArticleCard, "topic" | "words" | "publishedAt">; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 text-small text-grey-500", className)}>
      <Tag>{TOPIC_LABEL[article.topic]}</Tag>
      <span>{readingMinutes(article.words)} min read</span>
      <span aria-hidden="true">·</span>
      <time dateTime={article.publishedAt.toISOString()}>{formatDate(article.publishedAt)}</time>
    </div>
  );
}

export function ArticleCardView({ article, index = 0, large = false }: { article: ArticleCard; index?: number; large?: boolean }) {
  return (
    <Link href={`/insights/${article.slug}`} className="group block" data-reveal style={{ ["--i" as string]: index }}>
      <ArticleCover article={article} sizes={large ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 768px) 33vw, 100vw"}
        className={cn(large ? "aspect-[16/10]" : "aspect-[4/3]", "[&>*]:transition-transform [&>*]:duration-[800ms] [&>*]:ease-out group-hover:[&>*]:scale-[1.04]")} />
      <ArticleMeta article={article} className="mt-5" />
      <h3 className={cn("mt-3 text-grey-950 transition-colors group-hover:text-burgundy-700", large ? "text-h2" : "text-h3")}>{article.title}</h3>
      {large && <p className="mt-3 max-w-[40rem] text-grey-700">{article.excerpt}</p>}
    </Link>
  );
}

function Inlines({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.t) {
          case "text":
            return <span key={i}>{n.v}</span>;
          case "strong":
            return <strong key={i} className="font-semibold text-grey-950"><Inlines nodes={n.c} /></strong>;
          case "em":
            return <em key={i}><Inlines nodes={n.c} /></em>;
          case "link":
            return n.href.startsWith("/") ? (
              <Link key={i} href={n.href} className="font-semibold text-burgundy-700 underline underline-offset-4"><Inlines nodes={n.c} /></Link>
            ) : (
              <a key={i} href={n.href} rel="noopener noreferrer" target="_blank" className="font-semibold text-burgundy-700 underline underline-offset-4"><Inlines nodes={n.c} /></a>
            );
        }
      })}
    </>
  );
}

/** Renders the safe Markdown subset (D-045) as React. Nothing here is raw HTML. */
export function ArticleBody({ body, className }: { body: string; className?: string }) {
  const blocks = parseBody(body);
  return (
    <div className={cn("flex flex-col gap-6 text-[1.125rem] leading-[1.75] text-grey-700", className)}>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "h2":
            return <h2 key={i} className="mt-6 font-display text-[1.875rem] leading-tight tracking-[-0.015em] text-grey-950"><Inlines nodes={b.c} /></h2>;
          case "h3":
            return <h3 key={i} className="mt-2 text-[1.25rem] font-semibold text-grey-950"><Inlines nodes={b.c} /></h3>;
          case "p":
            return <p key={i}><Inlines nodes={b.c} /></p>;
          case "quote":
            return (
              <blockquote key={i} className="my-2 border-l-2 border-burgundy-500 pl-6 font-display text-[1.5rem] leading-snug italic text-burgundy-700">
                <Inlines nodes={b.c} />
              </blockquote>
            );
          case "ul":
          case "ol": {
            const L = b.t;
            return (
              <L key={i} className={cn("flex flex-col gap-2 pl-6", L === "ul" ? "list-disc marker:text-pink-500" : "list-decimal marker:font-semibold marker:text-burgundy-700")}>
                {b.items.map((it, k) => <li key={k} className="pl-1"><Inlines nodes={it} /></li>)}
              </L>
            );
          }
        }
      })}
    </div>
  );
}
