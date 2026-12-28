import { SplitWords } from "@/components/motion/split-words";
import { SectionLabel } from "@/components/ui/labels";
import { cn } from "@/lib/cn";
import { PortraitSlot } from "./art";
import { CueWheel, type WheelItem } from "./cue-wheel";

type Part = string | { em: string };

/** A cue card: the card a host holds on stage. Carries a real step or option from the page, never decoration. */
export type Cue = { title: string; line?: string; href?: string };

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
  wheel,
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
  /** D-069: a picker wheel of options with icons, rolling on its own, instead of cue cards. */
  wheel?: WheelItem[];
  children?: React.ReactNode;
}) {
  const staged = Boolean(cues?.length || portrait || wheel?.length);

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
            {/* With a portrait, the page's options sit under the intro as jump links, so the photo stays clear. */}
            {portrait && cues && cues.length > 0 && (
              <ul aria-label={cuesTitle} className="intro-rise mt-9 flex flex-wrap gap-2">
                {cues.map((c) => (
                  <li key={c.title}>
                    {c.href ? (
                      <a href={c.href} className="glass-chip inline-flex min-h-11 items-center gap-2 rounded-pill px-4 text-small font-medium text-white transition-colors duration-[200ms] hover:bg-white/15">
                        {c.title}
                        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 text-pink-300" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 3v10M4 9l4 4 4-4" />
                        </svg>
                      </a>
                    ) : (
                      <span className="glass-chip inline-flex min-h-11 items-center rounded-pill px-4 text-small font-medium text-white">{c.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {children}
          </div>

          <div className={cn("relative lg:col-span-5", portrait ? "stage-portrait-col self-stretch" : "lg:py-6")}>
            {portrait ? (
              <div className="stage-portrait relative mx-auto aspect-[4/5] w-full max-w-[18rem] md:max-w-[24rem] lg:mr-0">
                <div className="stage-arch relative h-full overflow-hidden">
                  <PortraitSlot name={portrait.name} alt={portrait.alt} focus={portrait.focus} tint="wine" variant="arch" priority sizes="(min-width: 1024px) 28rem, 70vw" />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-burgundy-900/50 via-transparent to-transparent" />
                </div>
              </div>
            ) : wheel?.length ? (
              <CueWheel items={wheel} title={cuesTitle} />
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
            <span aria-hidden="true" className="cue-badge">
              {numbered ? <span className="cue-num serif-em">{i + 1}</span> : <span className="cue-dot" />}
            </span>
            <span className={`self-center text-[1.0625rem] font-semibold tracking-[-0.02em] text-white ${c.line ? "" : "row-span-2"}`}>{c.title}</span>
            {c.line && <span className="col-start-2 block text-small text-pretty text-pink-100">{c.line}</span>}
          </li>
        ))}
      </List>
    </div>
  );
}
