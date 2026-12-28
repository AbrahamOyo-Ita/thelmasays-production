import { businesses as defaults, type Tint } from "@/content/demo";
import { cn } from "@/lib/cn";
import { ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/labels";
import { SplitWords } from "@/components/motion/split-words";

const dark: Tint[] = ["burgundy", "wine"];
const cardBg: Record<Tint, string> = {
  pink: "bg-pink-100",
  burgundy: "bg-burgundy-900",
  porcelain: "bg-porcelain ring-1 ring-grey-200",
  blush: "bg-pink-50",
  wine: "bg-burgundy-700",
  rose: "bg-pink-300",
};

type Card = (typeof defaults)[number] & { price: string };

/**
 * D-068: every business at once, in a calm grid (three across on desktop, two on tablets, one on phones).
 * No pinned scrolling: each card is whole the moment it is on screen. One pill button per card leads straight
 * to that business's form, which lands in the admin inbox once the database is connected.
 * A price shows only once a publisher has approved one (WEB-006); until then the button does the talking.
 */
export function Businesses({ items = defaults.map((b) => ({ ...b, price: "Request a quote" })) }: { items?: Card[] }) {
  return (
    <section id="businesses" aria-labelledby="biz-title" className="section-y bg-white">
      <div className="container-x">
        <div className="mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <SectionLabel>Her businesses</SectionLabel>
            <SplitWords as="h2" id="biz-title" className="mt-6 max-w-[14ch] text-h1 text-grey-950" parts={["One standard, ", { em: "many" }, " doors."]} />
          </div>
          <p className="max-w-sm text-grey-700" data-reveal>
            Each business runs on its own, with Thelma&apos;s eye on every detail. Pick the one that fits what you need today.
          </p>
        </div>

        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5" aria-label="Businesses">
          {items.map((b, i) => {
            const isDark = dark.includes(b.tint);
            const priced = b.price && b.price !== "Request a quote";
            return (
              <li
                key={b.slug}
                data-reveal
                style={{ ["--i" as string]: i % 3 }}
                className={cn("biz-card group flex flex-col overflow-hidden rounded-media", cardBg[b.tint], isDark ? "on-dark text-white" : "text-grey-950")}
              >
                <div className="biz-art relative aspect-[16/9]">
                  {/* Typographic art: the business's own word, set large in the accent voice and cropped by the card. */}
                  <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
                    <span className={cn("biz-ring absolute rounded-full border", isDark ? "border-pink-300/30" : "border-burgundy-700/15")} style={{ ["--k" as string]: i }} />
                    <span
                      data-word={b.kind}
                      style={{ ["--chars" as string]: b.kind.length }}
                      className={cn("biz-word serif-em absolute", isDark ? "text-pink-300" : b.tint === "rose" ? "text-burgundy-700" : "text-pink-300")}
                    />
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-7 pt-2 md:p-8 md:pt-2">
                  <h3 className="text-h3">{b.name}</h3>
                  <p className={cn("mt-3 text-pretty", isDark ? "text-pink-100" : "text-grey-700")}>{b.line}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-8">
                    <ButtonLink href={b.cta.href} variant={isDark ? "inverse" : "primary"} arrow>
                      {b.cta.label}
                      <span className="sr-only">: {b.name}</span>
                    </ButtonLink>
                    {priced && <p className={cn("tabular text-small font-semibold", isDark ? "text-pink-100" : "text-burgundy-700")}>{b.price}</p>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
