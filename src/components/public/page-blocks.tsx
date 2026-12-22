import Image from "next/image";
import Link from "next/link";
import { ArticleBody } from "@/components/public/articles";
import { VideoPlayer } from "@/components/public/cms/video-player";
import { SubscribeForm } from "@/components/public/subscribe-form";
import { ButtonLink } from "@/components/ui/button";
import type { Block } from "@/domain/cms/blocks";
import { publicMedia, videoForPlayer } from "@/domain/cms/media-library";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/media-file";
import { formatDate } from "@/lib/time";

export type EventItem = { slug: string; name: string; venue: string; startsAt: Date };

const isExternal = (href: string) => href.startsWith("https://");

function Heading({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  return <h2 id={id} className={cn("text-h1 text-grey-950", className)}>{children}</h2>;
}

async function VideoBlock({ mediaId, title }: { mediaId: string; title: string }) {
  const media = await publicMedia(mediaId);
  const video = media ? videoForPlayer(media) : null;
  if (!video) return null;
  return (
    <section aria-label={title || video.title} className="container-x py-10 md:py-14">
      <VideoPlayer video={video} title={title || undefined} className="rounded-media" />
      {video.caption && <p className="mt-3 text-small text-grey-500">{video.caption}</p>}
    </section>
  );
}

/**
 * WEB-001: renders typed blocks as React. Nothing an editor types becomes HTML. The first block's headline is
 * the page's h1 when it is a hero; otherwise the page shell provides one.
 */
export function PageBlocks({ blocks, events }: { blocks: Block[]; events: EventItem[] | null }) {
  return (
    <>
      {blocks.map((b, i) => {
        const id = `block-${i}`;
        switch (b.type) {
          case "hero":
            return (
              <section key={i} aria-labelledby={id} className={cn("container-x", i === 0 ? "pt-10 pb-16 md:pt-20 md:pb-24" : "section-y")}>
                {b.eyebrow && <p className="eyebrow text-burgundy-700">{b.eyebrow}</p>}
                {i === 0 ? (
                  <h1 id={id} className="mt-6 max-w-[18ch] text-display text-grey-950">{b.title}</h1>
                ) : (
                  <Heading id={id} className="mt-6 max-w-[20ch]">{b.title}</Heading>
                )}
                {b.intro && <p className="mt-6 max-w-[48ch] text-lead text-grey-700">{b.intro}</p>}
                {b.ctaLabel && b.ctaHref && <ButtonLink href={b.ctaHref} size="lg" className="mt-10" arrow>{b.ctaLabel}</ButtonLink>}
              </section>
            );
          case "rich_text":
            return (
              <section key={i} aria-label="Text" className="container-x py-10 md:py-14">
                <ArticleBody body={b.body} className="mx-auto max-w-[42rem]" />
              </section>
            );
          case "media":
            return (
              <figure key={i} className="container-x py-10 md:py-14">
                <div className="relative aspect-[16/9] overflow-hidden rounded-media bg-porcelain">
                  <Image src={mediaUrl(b.image.path)} alt={b.image.alt} fill sizes="(min-width: 1280px) 1216px, 100vw" className="object-cover" />
                </div>
                {b.caption && <figcaption className="mt-3 text-small text-grey-500">{b.caption}</figcaption>}
              </figure>
            );
          case "video":
            return <VideoBlock key={i} mediaId={b.mediaId} title={b.title} />;
          case "card_grid":
            return (
              <section key={i} aria-labelledby={b.title ? id : undefined} aria-label={b.title ? undefined : "Cards"} className="container-x section-y">
                {b.title && <Heading id={id} className="mb-10">{b.title}</Heading>}
                <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {b.cards.map((c, j) => (
                    <li key={j} className="relative flex flex-col gap-3 rounded-card border border-grey-200 bg-white p-6 transition-colors duration-[200ms] hover:border-burgundy-700">
                      <h3 className="text-h3 font-display">
                        {c.href ? (
                          <Link href={c.href} className="after:absolute after:inset-0 after:content-['']" {...(isExternal(c.href) ? { rel: "noopener noreferrer", target: "_blank" } : {})}>{c.title}</Link>
                        ) : c.title}
                      </h3>
                      {c.body && <p className="text-grey-700">{c.body}</p>}
                      {c.href && <span aria-hidden="true" className="mt-auto text-burgundy-700">→</span>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "cta_band":
            return (
              <section key={i} aria-labelledby={id} className="on-dark bg-burgundy-900 text-white">
                <div className="container-x flex flex-col items-start gap-6 py-16 md:flex-row md:items-end md:justify-between md:py-24">
                  <div>
                    <h2 id={id} className="max-w-[20ch] text-h1">{b.title}</h2>
                    {b.body && <p className="mt-4 max-w-[48ch] text-pink-100">{b.body}</p>}
                  </div>
                  <ButtonLink href={b.ctaHref} variant="inverse" size="lg" arrow>{b.ctaLabel}</ButtonLink>
                </div>
              </section>
            );
          case "faq":
            return (
              <section key={i} aria-labelledby={id} className="container-x section-y">
                <Heading id={id} className="mb-8">{b.title || "Questions"}</Heading>
                <div className="mx-auto max-w-[48rem] divide-y divide-grey-200 border-y border-grey-200">
                  {b.items.map((q, j) => (
                    <details key={j} className="group py-2">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                        {q.q}
                        <span aria-hidden="true" className="text-burgundy-700 transition-transform duration-[200ms] group-open:rotate-45">+</span>
                      </summary>
                      <p className="pb-4 text-grey-700 whitespace-pre-line">{q.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          case "testimonials":
            return (
              <section key={i} aria-labelledby={b.title ? id : undefined} aria-label={b.title ? undefined : "Testimonials"} className="container-x section-y">
                {b.title && <Heading id={id} className="mb-12">{b.title}</Heading>}
                <ul className="grid gap-12 md:grid-cols-3 md:gap-8">
                  {b.items.map((t, j) => (
                    <li key={j}>
                      <figure className="flex h-full flex-col justify-between gap-8 border-t border-burgundy-700 pt-8">
                        <blockquote className="font-display text-[1.5rem] leading-snug text-grey-950">“{t.quote}”</blockquote>
                        <figcaption className="text-small">
                          <span className="block font-semibold text-grey-950">{t.name}</span>
                          {t.role && <span className="text-grey-500">{t.role}</span>}
                        </figcaption>
                      </figure>
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "stats":
            return (
              <section key={i} aria-labelledby={b.title ? id : undefined} aria-label={b.title ? undefined : "Figures"} className="on-dark bg-burgundy-900 text-white">
                <div className="container-x py-16 md:py-24">
                  {b.title && <h2 id={id} className="text-h1">{b.title}</h2>}
                  <dl className="mt-10 grid grid-cols-1 border-t border-white/15 sm:grid-cols-2 lg:grid-cols-3">
                    {b.items.map((s, j) => (
                      <div key={j} className="flex flex-col-reverse gap-3 border-b border-white/15 py-8 sm:pr-8">
                        <dt className="text-small text-pink-100">{s.label}</dt>
                        <dd className="tabular font-display text-[clamp(3rem,2rem+3vw,5rem)] leading-none">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-6 text-micro text-pink-100">Source: {b.source}</p>
                </div>
              </section>
            );
          case "form_embed":
            return (
              <section key={i} aria-labelledby={id} className="container-x section-y">
                <div className="mx-auto max-w-[40rem] rounded-card bg-porcelain p-8 md:p-12">
                  <h2 id={id} className="text-h2">{b.title || (b.form === "newsletter" ? "Get new notes by email" : "Tell us what you need")}</h2>
                  {b.form === "newsletter" ? (
                    <div className="mt-6"><SubscribeForm /></div>
                  ) : (
                    <>
                      <p className="mt-3 text-grey-700">Choose what you need and we take you to the right form.</p>
                      <ButtonLink href="/contact" className="mt-6" arrow>Get in touch</ButtonLink>
                    </>
                  )}
                </div>
              </section>
            );
          case "event_list": {
            const list = (events ?? []).slice(0, b.limit);
            return (
              <section key={i} aria-labelledby={id} className="container-x section-y">
                <Heading id={id} className="mb-8">{b.title || "Coming up"}</Heading>
                {list.length === 0 ? (
                  <p className="text-grey-700">No events on sale right now. <Link href="/herhaven" className="font-semibold text-burgundy-700 underline underline-offset-4">See HerHaven</Link></p>
                ) : (
                  <ul className="divide-y divide-grey-200 border-y border-grey-200">
                    {list.map((e) => (
                      <li key={e.slug} className="relative flex flex-wrap items-baseline justify-between gap-3 py-5 hover:bg-pink-50">
                        <Link href={`/events/${e.slug}`} className="text-h3 font-display after:absolute after:inset-0 after:content-['']">{e.name}</Link>
                        <span className="text-small text-grey-500">{formatDate(e.startsAt)} · {e.venue}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          }
        }
      })}
    </>
  );
}
