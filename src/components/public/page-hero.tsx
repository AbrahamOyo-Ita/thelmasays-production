import { SplitWords } from "@/components/motion/split-words";
import { SectionLabel } from "@/components/ui/labels";
import { cn } from "@/lib/cn";
import { PortraitSlot } from "./art";

type Part = string | { em: string };

/** A cue card: the card a host holds on stage. Carries a real step or option from the page, never decoration. */
export type Cue = { title: string; line?: string };

/**
 * Inner-page hero. H1 is in first paint (word split animates transform only).
 *
 * D-063: with `cues` or `portrait`, the page opens on her stage, like the home page: an inset burgundy stage
 * under a soft spotlight. On the right, a fan of cue cards carries the page's real steps (`numbered`) or options;
 * or Thelma stands in the arch. Without them it stays a calm typographic hero (policies, letters, forms).
 */
export function PageHero({
  label,
  title,
  intro,
  cues,
  cuesTitle,
  numbered = false,
  portrait,
  children,
}: {
  index?: string;
  label: string;
  title: Part[];
  intro?: string;
  cues?: Cue[];
  cuesTitle?: string;
  /** True when the cues are a sequence (steps). Lists of options stay unnumbered. */
  numbered?: boolean;
  portrait?: { name: string; alt: string; focus?: string };
  children?: React.ReactNode;
}) {
  const staged = Boolean(cues?.length || portrait);

  if (!staged) {
    return (
      <section className="pt-10 pb-[var(--section-y)] md:pt-20">
        <div className="container-x">
          <SectionLabel>{label}</SectionLabel>
          <SplitWords as="h1" mode="intro" className="mt-6 max-w-[18ch] text-display text-grey-950" parts={title} />
          {intro && <p className="intro-rise mt-8 max-w-[38rem] text-lead text-pretty text-grey-700">{intro}</p>}
          {children}
        </div>
      </section>
    );
  }

  return (
    <section className="page-stage-wrap">
      <div className="page-stage on-dark relative overflow-clip bg-burgundy-900 text-white">
        <div aria-hidden="true" className="stage-beam" />
        <div aria-hidden="true" className="stage-floor" />

        <div className="page-stage-grid relative grid grid-cols-1 items-center gap-y-12 lg:grid-cols-12 lg:gap-x-10">
          <div className={cn("relative z-10 lg:col-span-7", portrait && "lg:pb-16")}>
            <SectionLabel tone="dark">{label}</SectionLabel>
            <SplitWords as="h1" mode="intro" className="mt-6 max-w-[16ch] text-display text-white" parts={title} />
            {intro && <p className="intro-rise mt-7 max-w-[36rem] text-lead text-pretty text-pink-100">{intro}</p>}
            {children}
          </div>

          <div className={cn("relative lg:col-span-5", portrait ? "self-end" : "lg:py-6")}>
            {portrait ? (
              <div className="relative mx-auto aspect-[4/5] w-full max-w-[17rem] md:max-w-[24rem]">
                <div className="stage-arch relative h-full overflow-hidden">
                  <PortraitSlot name={portrait.name} alt={portrait.alt} focus={portrait.focus} tint="wine" variant="arch" priority sizes="(min-width: 1024px) 24rem, 70vw" />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-burgundy-900/60 via-transparent to-transparent" />
                </div>
                {cues && cues.length > 0 && (
                  <ul aria-label={cuesTitle} className="absolute inset-x-[-6%] bottom-6 flex flex-wrap justify-center gap-2">
                    {cues.map((c) => (
                      <li key={c.title} className="glass-chip rounded-pill px-3.5 py-2 text-small font-medium text-white">
                        {c.title}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <CueCards cues={cues ?? []} title={cuesTitle} numbered={numbered} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A loose fan of cue cards on desktop; a swipeable row on phones. */
function CueCards({ cues, title, numbered }: { cues: Cue[]; title?: string; numbered: boolean }) {
  const List = numbered ? "ol" : "ul";
  return (
    <div>
      {title && <p className="mb-4 text-small text-pink-100 lg:sr-only">{title}</p>}
      <List aria-label={title} tabIndex={0} className="cue-fan rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pink-300">
        {cues.map((c, i) => (
          <li key={c.title} className="cue" style={{ ["--n" as string]: i, ["--count" as string]: cues.length }}>
            <span className="flex items-baseline gap-3">
              {numbered && <span className="cue-num serif-em">{i + 1}</span>}
              <span className="text-[1.0625rem] font-semibold tracking-[-0.02em] text-grey-950">{c.title}</span>
            </span>
            {c.line && <span className="mt-2 block text-small text-pretty text-grey-700">{c.line}</span>}
          </li>
        ))}
      </List>
    </div>
  );
}
