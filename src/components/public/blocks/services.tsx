import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/labels";
import { CLEANING_SERVICES } from "@/domain/ops/cleaning-options";
import type { BlockOf } from "@/domain/cms/blocks";
import type { MediaMap } from "@/domain/cms/media-types";
import { AbstractArt } from "../abstract-art";
import { EmText } from "../cms/headline";
import { CmsImage, pick } from "../cms/media";

type P<T> = { block: T; index?: string; media: MediaMap };
const variants = ["arch", "orb", "bands"] as const;

export function ServiceCards({ block, media }: P<BlockOf<"service_cards">>) {
  return (
    <section aria-label="Service list" className="pb-[var(--section-y-lg)]">
      <ul className="container-x grid gap-6 md:grid-cols-3">
        {block.items.map((s, i) => (
          <li key={`${i}-${s.name}`} data-reveal style={{ ["--i" as string]: i }}>
            <Link href={s.cta.href} className="group flex h-full flex-col">
              <div className="relative aspect-[4/5] overflow-hidden rounded-media">
                <CmsImage media={pick(media, s.image)} tint={s.tint} variant={variants[i % 3]} sizes="(min-width: 768px) 33vw, 100vw" className="transition-transform duration-[800ms] ease-out group-hover:scale-[1.04]" />
              </div>
              <h2 className="mt-6 text-h3">{s.name}</h2>
              <p className="mt-2 text-grey-700">{s.line}</p>
              <span className="mt-5 inline-flex items-center gap-2 self-start border-b border-burgundy-700 pb-1 font-semibold text-burgundy-700">
                {s.cta.label} <span aria-hidden="true">→</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
/** Service names and descriptions come from the booking form options, so the page and the form always match. */
export function CleanTypes({ block, index }: P<BlockOf<"clean_types">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y bg-porcelain">
      <div className="container-x">
        {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
        <h2 id={`${block.id}-title`} className="mt-6 text-h1">
          <EmText text={block.title} />
        </h2>
        <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {CLEANING_SERVICES.map((s, i) => (
            <li key={s.value} className="flex flex-col rounded-card bg-white p-6" data-reveal style={{ ["--i" as string]: i }}>
              <div className="mb-6 aspect-square overflow-hidden rounded-card">
                <AbstractArt tint={(["pink", "blush", "porcelain", "rose"] as const)[i] ?? "pink"} variant={(["arch", "orb", "bands", "arch"] as const)[i] ?? "arch"} />
              </div>
              <h3 className="text-h3">{s.title}</h3>
              <p className="mt-2 text-small text-grey-700">{s.description}</p>
              <p className="mt-auto pt-6 text-small font-semibold text-burgundy-700">{block.cardCta}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Steps({ block, index }: P<BlockOf<"steps">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg">
      <div className="container-x grid-12 gap-y-12">
        <div className="col-span-12 md:col-span-4">
          {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
          <h2 id={`${block.id}-title`} className="mt-6 text-h1">
            <EmText text={block.title} />
          </h2>
        </div>
        <ol className="col-span-12 md:col-span-7 md:col-start-6">
          {block.items.map((s, i) => (
            <li key={`${i}-${s.title}`} className="grid grid-cols-[3rem_1fr] gap-6 border-t hairline py-7" data-reveal style={{ ["--i" as string]: i }}>
              <span className="tabular font-display text-h3 text-burgundy-700">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-h3">{s.title}</h3>
                <p className="mt-1 text-grey-700">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function AreasBand({ block }: P<BlockOf<"areas_band">>) {
  const text = [block.areas.length ? `${block.areas.join(", ")}.` : "", block.body].filter(Boolean).join(" ");
  return (
    <section aria-labelledby={`${block.id}-title`} className="on-dark section-y bg-burgundy-900 text-white">
      <div className="container-x flex flex-col gap-10 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow text-pink-300">{block.eyebrow}</p>
          <h2 id={`${block.id}-title`} className="mt-4 text-h2">
            <EmText text={block.title} />
          </h2>
          {text && <p className="mt-4 max-w-md text-pink-100">{text}</p>}
        </div>
        {block.cta.label && block.cta.href && (
          <ButtonLink href={block.cta.href} variant="inverse" size="lg" arrow>
            {block.cta.label}
          </ButtonLink>
        )}
      </div>
    </section>
  );
}

export function ContactRoutes({ block }: P<BlockOf<"contact_routes">>) {
  return (
    <section aria-label="Choose what you need" className="pb-[var(--section-y-lg)]">
      <ul className="container-x grid gap-3 md:grid-cols-2">
        {block.items.map((r, i) => (
          <li key={`${i}-${r.link.label}`} data-reveal style={{ ["--i" as string]: i }}>
            <Link href={r.link.href} className="group flex min-h-20 items-center justify-between gap-6 rounded-card border border-grey-200 px-6 py-5 transition-[background-color,border-color] duration-[200ms] hover:border-burgundy-700 hover:bg-pink-50">
              <span className="font-display text-h3">{r.link.label}</span>
              <span aria-hidden="true" className="text-burgundy-700 transition-transform duration-[200ms] group-hover:translate-x-1">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
