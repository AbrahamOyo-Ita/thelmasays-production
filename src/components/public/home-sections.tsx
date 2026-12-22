import { AbstractArt } from "./abstract-art";
import Link from "next/link";
import { DemoLabel, SectionLabel, Tag } from "@/components/ui/labels";
import { ButtonLink } from "@/components/ui/button";
import { CountUp } from "@/components/motion/count-up";
import type { BlockOf } from "@/domain/cms/blocks";
import type { MediaMap } from "@/domain/cms/media-types";
import { EmText, Headline } from "./cms/headline";
import { CmsImage, CmsMedia, pick } from "./cms/media";
import { SubscribeForm } from "./subscribe-form";

type Props<T> = { block: T; index?: string; media: MediaMap };

/** Featured work: the first item is the large lead (video or image), the rest sit beside it. */
export function FeaturedWork({ block, index, media }: Props<BlockOf<"featured_work">>) {
  const [lead, ...rest] = block.items;
  const leadMedia = pick(media, lead?.media);
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg bg-porcelain">
      <div className="container-x">
        <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
          <div>
            {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
            <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
          </div>
          {block.demo && <DemoLabel />}
        </div>
        <div className="grid-12 gap-y-10">
          {lead && (
            <figure className={rest.length ? "col-span-12 md:col-span-7" : "col-span-12"}>
              <CmsMedia media={leadMedia} tint={lead.tint} variant="orb" frame={leadMedia ? "aspect-video" : "aspect-[4/5] md:aspect-[5/6]"} sizes="(min-width: 768px) 58vw, 100vw" videoTitle={lead.title} />
              <figcaption className="mt-5 flex items-baseline justify-between gap-6 border-t hairline pt-4">
                <span className="font-display text-h3">{lead.title}</span>
                {lead.meta && <span className="text-small text-grey-500">{lead.meta}</span>}
              </figcaption>
            </figure>
          )}
          {rest.length > 0 && (
            <div className="col-span-12 flex flex-col gap-10 md:col-span-4 md:col-start-9 md:pt-24">
              {rest.map((w, i) => (
                <figure key={`${i}-${w.title}`}>
                  <CmsMedia media={pick(media, w.media)} tint={w.tint} variant={i ? "bands" : "arch"} frame="aspect-[4/3]" sizes="(min-width: 768px) 33vw, 100vw" videoTitle={w.title} />
                  <figcaption className="mt-4 flex items-baseline justify-between gap-4 border-t hairline pt-3">
                    <span className="font-display text-[1.25rem] leading-snug">{w.title}</span>
                    <span className="tabular text-micro text-grey-500">{String(i + 2).padStart(2, "0")}</span>
                  </figcaption>
                  {w.meta && <p className="mt-1 text-small text-grey-500">{w.meta}</p>}
                </figure>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** PRD: hidden when there is no upcoming item (the editor hides the block). */
export function Upcoming({ block }: Props<BlockOf<"upcoming">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y">
      <div className="container-x">
        <div className="upcoming-band relative isolate grid items-center gap-8 overflow-hidden rounded-media p-7 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-12 md:p-12 lg:p-14">
          {/* The arch window: same shape as her portrait, so the invitation reads as hers. */}
          <div className="relative hidden aspect-[3/4] w-40 overflow-hidden rounded-t-full rounded-b-[14px] shadow-[var(--shadow-glow)] md:block lg:w-48" data-reveal>
            <AbstractArt tint="wine" variant="orb" />
          </div>
          <div className="relative">
            <p className="text-small font-semibold text-burgundy-700">{block.eyebrow}</p>
            <h2 id={`${block.id}-title`} className="mt-3 text-h2" data-reveal>
              <EmText text={block.title} />
            </h2>
            {block.body && (
              <p className="mt-4 max-w-[34rem] text-grey-700" data-reveal style={{ ["--i" as string]: 1 }}>
                {block.body}
              </p>
            )}
            {block.demo && <DemoLabel className="mt-5" />}
          </div>
          {block.cta.label && block.cta.href && (
            <div className="relative md:justify-self-end">
              <ButtonLink href={block.cta.href} size="lg" arrow>
                {block.cta.label}
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function Stats({ block, index }: Props<BlockOf<"stats">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="on-dark section-y-lg bg-burgundy-900 text-white">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            {index && (
              <SectionLabel index={index} tone="dark">
                {block.label}
              </SectionLabel>
            )}
            <Headline id={`${block.id}-title`} className="mt-6 max-w-[16ch] text-h1" text={block.title} />
          </div>
          {block.demo && <DemoLabel tone="dark" />}
        </div>
        <dl className="mt-16 grid grid-cols-1 border-t border-white/15 sm:grid-cols-2 lg:grid-cols-4">
          {block.items.map((s, i) => (
            <div key={`${i}-${s.label}`} className="flex flex-col-reverse gap-3 border-b border-white/15 py-8 sm:pr-8 lg:border-b-0 lg:border-r lg:last:border-r-0 lg:[&:not(:first-child)]:pl-8" data-reveal style={{ ["--i" as string]: i }}>
              <dt className="text-small text-pink-100">
                {s.label}
                {s.isDemo && <span className="ml-2 text-pink-300">(demo)</span>}
              </dt>
              <dd className="font-display text-[clamp(3.5rem,2.5rem+3vw,6rem)] leading-none text-white">
                <CountUp value={s.value} suffix={s.suffix} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** PRD §13: testimonials are verified only, with consent on record. Demo blocks show their label instead. */
export function Testimonials({ block, index }: Props<BlockOf<"testimonials">>) {
  const items = block.items.filter((t) => t.consent || block.demo);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
            <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
          </div>
          {block.demo && <DemoLabel />}
        </div>
        <ul className="mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
          {items.map((t, i) => (
            <li key={`${i}-${t.name}`} data-reveal style={{ ["--i" as string]: i }}>
              <figure className="flex h-full flex-col justify-between gap-8 border-t border-burgundy-700 pt-8">
                <blockquote className="font-display text-[1.5rem] leading-snug text-grey-950">
                  <span aria-hidden="true" className="mb-2 block font-display text-[3rem] leading-none text-pink-500">
                    “
                  </span>
                  {t.quote}
                </blockquote>
                <figcaption className="text-small">
                  <span className="block font-semibold text-grey-950">{t.name}</span>
                  {t.role && <span className="text-grey-500">{t.role}</span>}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const insightTints = ["porcelain", "blush", "pink"] as const;
const insightVariants = ["bands", "arch", "orb"] as const;

export function Insights({ block, index, media }: Props<BlockOf<"insights">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg border-t hairline">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
            <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
          </div>
          {block.demo && <DemoLabel />}
        </div>
        {block.items.length > 0 && (
          <ul className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {block.items.map((a, i) => (
              <li key={`${i}-${a.title}`} data-reveal style={{ ["--i" as string]: i }}>
                <Link href={a.link.href || "/insights"} className="group block">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-media">
                    <CmsImage media={pick(media, a.image)} tint={insightTints[i] ?? "pink"} variant={insightVariants[i] ?? "arch"} sizes="(min-width: 768px) 33vw, 100vw" className="transition-transform duration-[800ms] ease-out group-hover:scale-[1.04]" />
                  </div>
                  {(a.tag || a.read) && (
                    <div className="mt-5 flex items-center gap-3 text-small text-grey-500">
                      {a.tag && <Tag>{a.tag}</Tag>}
                      {a.read && <span>{a.read}</span>}
                    </div>
                  )}
                  <h3 className="mt-3 text-h3 text-grey-950 transition-colors group-hover:text-burgundy-700">{a.title}</h3>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-20 grid-12 items-center gap-y-8 border-t hairline pt-14">
          <div className="col-span-12 md:col-span-5">
            <h3 className="text-h2">
              <EmText text={block.newsletterTitle} />
            </h3>
            {block.newsletterBody && <p className="mt-3 text-grey-700">{block.newsletterBody}</p>}
          </div>
          <div className="col-span-12 md:col-span-6 md:col-start-7">
            <SubscribeForm />
          </div>
        </div>
      </div>
    </section>
  );
}
