import { ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/labels";
import type { BlockOf } from "@/domain/cms/blocks";
import type { MediaMap } from "@/domain/cms/media-types";
import { cn } from "@/lib/cn";
import { EmText, Headline } from "../cms/headline";
import { CmsMedia, pick } from "../cms/media";
import { RichText } from "../cms/rich-text";
import { VideoPlayer } from "../cms/video-player";

type P<T> = { block: T; index?: string; media: MediaMap };

export function RichTextBlock({ block, index }: P<BlockOf<"rich_text">>) {
  const labelled = Boolean(block.title);
  return (
    <section aria-labelledby={labelled ? `${block.id}-title` : undefined} aria-label={labelled ? undefined : "Text"} className="section-y">
      <div className="container-x grid-12 gap-y-8">
        {(block.label || block.title) && (
          <div className="col-span-12 md:col-span-4">
            {index && block.label && <SectionLabel index={index}>{block.label}</SectionLabel>}
            {block.title && <Headline id={`${block.id}-title`} className="mt-6 text-h2" text={block.title} />}
          </div>
        )}
        <div className={cn("col-span-12 max-w-[42rem] text-body", block.label || block.title ? "md:col-span-7 md:col-start-6" : "md:col-span-8 md:col-start-3")} data-reveal>
          <RichText text={block.body} />
        </div>
      </div>
    </section>
  );
}

export function MediaBlock({ block, media }: P<BlockOf<"media">>) {
  const m = pick(media, block.media);
  if (!m) return null;
  return (
    <section aria-label={block.caption || (m.kind === "video" ? m.title : "Image")} className="pb-[var(--section-y)]">
      <figure className={cn("container-x", block.width === "contained" && "max-w-[56rem]")}>
        <CmsMedia media={m} frame={m.kind === "image" && m.width && m.height ? "" : "aspect-[16/9]"} ratio={m.kind === "image" && m.width && m.height ? m.width / m.height : undefined} sizes={block.width === "wide" ? "100vw" : "(min-width: 1024px) 56rem, 100vw"} />
        {block.caption && <figcaption className="mt-4 text-small text-grey-500">{block.caption}</figcaption>}
      </figure>
    </section>
  );
}

export function VideoGallery({ block, index, media }: P<BlockOf<"video_gallery">>) {
  const videos = block.items.map((it) => ({ it, m: pick(media, it.media) })).filter((x) => x.m?.kind === "video");
  if (!videos.length) return null;
  const portraitOnly = videos.every((v) => v.m?.kind === "video" && v.m.orientation === "portrait");
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg">
      <div className="container-x">
        {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
        <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
        <ul className={cn("mt-14 grid gap-8", portraitOnly ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-4" : "md:grid-cols-2")}>
          {videos.map(({ it, m }, i) =>
            m?.kind === "video" ? (
              <li key={`${i}-${it.media}`} data-reveal style={{ ["--i" as string]: i }}>
                <VideoPlayer video={m} title={it.title || m.title} className="rounded-media" />
                <p className="mt-4 font-display text-[1.25rem] leading-snug">{it.title || m.title}</p>
              </li>
            ) : null,
          )}
        </ul>
      </div>
    </section>
  );
}

export function CtaBand({ block }: P<BlockOf<"cta_band">>) {
  const dark = block.tone === "dark";
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y">
      <div className="container-x">
        <div className={cn("grid-12 items-center gap-y-8 rounded-media p-8 md:p-14", dark ? "on-dark bg-burgundy-900 text-white" : "bg-pink-50")}>
          <div className="col-span-12 md:col-span-8">
            {block.eyebrow && <p className={cn("eyebrow", dark ? "text-pink-300" : "text-burgundy-700")}>{block.eyebrow}</p>}
            <h2 id={`${block.id}-title`} className="mt-3 text-h2" data-reveal>
              <EmText text={block.title} />
            </h2>
            {block.body && <p className={cn("mt-3", dark ? "text-pink-100" : "text-grey-700")}>{block.body}</p>}
          </div>
          <div className="col-span-12 md:col-span-4 md:justify-self-end">
            <ButtonLink href={block.cta.href} size="lg" variant={dark ? "inverse" : "primary"} arrow>
              {block.cta.label}
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Faq({ block, index }: P<BlockOf<"faq">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg">
      <div className="container-x grid-12 gap-y-10">
        <div className="col-span-12 md:col-span-4">
          {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
          <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
        </div>
        <div className="col-span-12 md:col-span-7 md:col-start-6">
          {block.items.map((q, i) => (
            <details key={`${i}-${q.question}`} className="group border-t hairline py-2 last:border-b">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 font-display text-h3 [&::-webkit-details-marker]:hidden">
                {q.question}
                <span aria-hidden="true" className="text-burgundy-700 transition-transform duration-[200ms] group-open:rotate-45">
                  +
                </span>
              </summary>
              <div className="pb-6">
                <RichText text={q.answer} />
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
