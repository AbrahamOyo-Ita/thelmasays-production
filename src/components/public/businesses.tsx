import Link from "next/link";
import { PinnedRail } from "./pinned-rail";
import { businesses as defaults, type Tint } from "@/content/demo";
import { cn } from "@/lib/cn";
import { SectionLabel } from "@/components/ui/labels";
import { SplitWords } from "@/components/motion/split-words";

const dark: Tint[] = ["burgundy", "wine"];
const cardBg: Record<Tint, string> = {
  pink: "bg-pink-100",
  burgundy: "bg-burgundy-900",
  porcelain: "bg-porcelain",
  blush: "bg-pink-50",
  wine: "bg-burgundy-700",
  rose: "bg-pink-300",
};

/**
 * Desktop (1024+, motion allowed): pinned horizontal scroll via GSAP ScrollTrigger, loaded lazily by PinnedRail.
 * Mobile: native snap carousel. Reduced motion on desktop: a plain grid. Server-rendered: no hydration cost.
 */
export function Businesses({ items = defaults.map((b) => ({ ...b, price: "Request a quote" })) }: { items?: ((typeof defaults)[number] & { price: string })[] }) {
  const businesses = items;
  // GSAP wraps the pinned section in a pin-spacer. This div stays the node React owns and removes,
  // so leaving the page by a link cannot fail with removeChild.
  return (
    <div>
    <section id="businesses" aria-labelledby="biz-title" className="relative overflow-hidden bg-white py-[var(--section-y)] lg:flex lg:min-h-svh lg:flex-col lg:justify-center">
      <div className="container-x mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <SectionLabel>Her businesses</SectionLabel>
          <SplitWords as="h2" id="biz-title" className="mt-6 max-w-[14ch] text-h1 text-grey-950" parts={["One standard, ", { em: "many" }, " doors."]} />
        </div>
        <p className="max-w-sm text-grey-700" data-reveal>
          Each business runs on its own, with Thelma&apos;s eye on every detail. Pick the door that fits what you need today.
        </p>
      </div>

      <ul
        id="businesses-track"
        className={cn(
          "rail flex gap-4 overflow-x-auto px-[var(--gutter)] pb-4 md:gap-6",
          "lg:overflow-visible lg:data-[pinned]:will-change-transform",
          "motion-reduce:lg:grid motion-reduce:lg:grid-cols-3 motion-reduce:lg:overflow-visible",
        )}
        aria-label="Businesses"
      >
        {businesses.map((b, i) => {
          const isDark = dark.includes(b.tint);
          return (
            <li
              key={b.slug}
              className={cn(
                "group relative flex w-[84vw] shrink-0 flex-col overflow-hidden rounded-media sm:w-[66vw] md:w-[52vw] lg:w-[min(46rem,58vw)] lg:flex-row motion-reduce:lg:w-auto motion-reduce:lg:flex-col",
                cardBg[b.tint],
                isDark ? "on-dark text-white" : "text-grey-950",
              )}
            >
              <div className="flex flex-1 flex-col justify-end gap-10 p-7 md:p-10">
                <div>
                  <h3 className="text-h2">{b.name}</h3>
                  <p className={cn("mt-4 max-w-[30ch]", isDark ? "text-pink-100" : "text-grey-700")}>{b.line}</p>
                  {b.price ? (
                    <p className={cn("tabular mt-5 w-fit rounded-pill border px-3 py-1 text-small font-semibold", isDark ? "border-white/20 text-pink-100" : "border-burgundy-700/20 text-burgundy-700")}>{b.price}</p>
                  ) : null}
                  <Link
                    href={b.cta.href}
                    className={cn(
                      "mt-8 inline-flex min-h-11 items-center gap-2 border-b pb-1 font-semibold transition-[gap] duration-[200ms] hover:gap-3",
                      isDark ? "border-pink-300 text-white" : "border-burgundy-700 text-burgundy-700",
                    )}
                  >
                    {b.cta.label}
                    <span aria-hidden="true">→</span>
                    <span className="sr-only">: {b.name}</span>
                  </Link>
                </div>
              </div>
              <div className="biz-art relative aspect-[16/9] lg:aspect-auto lg:w-[42%] motion-reduce:lg:aspect-[16/9] motion-reduce:lg:w-auto">
                {/* Typographic art: the business's own word, set huge in the accent voice and cropped by the card. */}
                <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
                  <span className={cn("biz-ring absolute rounded-full border", isDark ? "border-pink-300/30" : "border-burgundy-700/15")} style={{ ["--k" as string]: i }} />
                  <span data-word={b.kind} style={{ ["--chars" as string]: b.kind.length }} className={cn("biz-word serif-em absolute", isDark ? "text-pink-300" : b.tint === "rose" ? "text-burgundy-700" : "text-pink-300")} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <PinnedRail sectionId="businesses" trackId="businesses-track" />
    </section>
    </div>
  );
}
