import { ButtonLink } from "@/components/ui/button";
import { DemoLabel, SectionLabel } from "@/components/ui/labels";
import type { BlockOf } from "@/domain/cms/blocks";
import type { MediaMap } from "@/domain/cms/media-types";
import { Headline } from "../cms/headline";
import { CmsMedia, pick } from "../cms/media";
import { RichText } from "../cms/rich-text";

type P<T> = { block: T; index?: string; media: MediaMap };

export function Bio({ block, media }: P<BlockOf<"bio">>) {
  return (
    <section aria-label="Biography" className="pb-[var(--section-y-lg)]">
      <div className="container-x grid-12 gap-y-12">
        <div className="col-span-12 md:col-span-6">
          <CmsMedia media={pick(media, block.portrait)} tint="pink" variant="arch" frame="aspect-[4/5]" sizes="(min-width: 768px) 50vw, 100vw" fillVideo />
        </div>
        <div className="col-span-12 flex flex-col justify-end md:col-span-5 md:col-start-8">
          <p className="font-display text-h3 text-grey-950" data-reveal>
            {block.lead}
          </p>
          {block.body && (
            <div className="mt-6" data-reveal>
              <RichText text={block.body} />
            </div>
          )}
          {(block.primary.label || block.secondary.label) && (
            <div className="mt-10 flex flex-wrap gap-3" data-reveal>
              {block.primary.label && block.primary.href && (
                <ButtonLink href={block.primary.href} size="lg" arrow>
                  {block.primary.label}
                </ButtonLink>
              )}
              {block.secondary.label && block.secondary.href && (
                <ButtonLink href={block.secondary.href} size="lg" variant="secondary">
                  {block.secondary.label}
                </ButtonLink>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function Values({ block, index }: P<BlockOf<"values">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg bg-porcelain">
      <div className="container-x">
        {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
        <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
        <dl className="mt-16 grid gap-10 md:grid-cols-3">
          {block.items.map((x, i) => (
            <div key={`${i}-${x.title}`} className="border-t border-burgundy-700 pt-6" data-reveal style={{ ["--i" as string]: i }}>
              <dt className="flex items-baseline gap-3 font-display text-h3">
                <span className="tabular text-small text-burgundy-700">{String(i + 1).padStart(2, "0")}</span>
                {x.title}
              </dt>
              <dd className="mt-3 text-grey-700">{x.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Timeline({ block, index }: P<BlockOf<"timeline">>) {
  return (
    <section aria-labelledby={`${block.id}-title`} className="section-y-lg">
      <div className="container-x grid-12 gap-y-12">
        <div className="col-span-12 md:col-span-4">
          {index && <SectionLabel index={index}>{block.label}</SectionLabel>}
          <Headline id={`${block.id}-title`} className="mt-6 text-h1" text={block.title} />
          {block.demo && <DemoLabel className="mt-6" />}
        </div>
        <ol className="col-span-12 md:col-span-7 md:col-start-6">
          {block.items.map((t, i) => (
            <li key={`${i}-${t.title}`} className="grid grid-cols-[4rem_1fr] gap-6 border-t hairline py-8" data-reveal style={{ ["--i" as string]: i }}>
              <span className="tabular font-display text-[1.25rem] text-burgundy-700">{t.year}</span>
              <div>
                <h3 className="text-h3">{t.title}</h3>
                {t.body && <p className="mt-2 text-grey-500">{t.body}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const ratio = { "16/9": "aspect-[16/9]", "21/9": "aspect-[21/9]", "4/3": "aspect-[4/3]" } as const;

export function WideImage({ block, media }: P<BlockOf<"wide_image">>) {
  const m = pick(media, block.media);
  return (
    <section aria-label={block.caption || "Image"} className="pb-[var(--section-y-lg)]">
      <figure className="container-x">
        <CmsMedia media={m} tint={block.tint} variant="orb" frame={ratio[block.ratio]} sizes="100vw" videoTitle={block.caption || undefined} />
        {block.caption && <figcaption className="mt-4 text-small text-grey-500">{block.caption}</figcaption>}
      </figure>
    </section>
  );
}
