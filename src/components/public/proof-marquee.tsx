import { mediaPlaceholders } from "@/content/demo";
import { DemoLabel } from "@/components/ui/labels";

/** Slow infinite marquee, pauses on hover and focus. Static wrap under reduced motion. Logos pending approval (Q4). */
export function ProofMarquee() {
  const Item = ({ name }: { name: string }) => (
    <li className="flex shrink-0 items-center gap-2.5 text-[clamp(1.0625rem,0.95rem+0.4vw,1.3125rem)] font-semibold tracking-[-0.02em] text-grey-500">
      <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-pink-50">
        <span className="size-1.5 rotate-45 bg-pink-300" />
      </span>
      {name}
    </li>
  );
  return (
    <section aria-labelledby="proof-title" className="py-8 md:py-10">
      {/* D-066: label, a hairline, then the names, in one calm row. */}
      <div className="container-x flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
        <div className="flex shrink-0 items-center justify-between gap-4 md:flex-col md:items-start md:gap-2">
          <h2 id="proof-title" className="text-small leading-tight font-medium text-grey-950">
            As seen and
            <br className="hidden md:block" /> heard on
          </h2>
          <DemoLabel />
        </div>
        <span aria-hidden="true" className="hidden h-12 w-px shrink-0 bg-grey-200 md:block" />
        <div className="marquee min-w-0 flex-1 overflow-hidden">
          <div className="flex">
            <ul className="marquee-track">
              {mediaPlaceholders.map((m) => (
                <Item key={m} name={m} />
              ))}
            </ul>
            <ul className="marquee-track" aria-hidden="true">
              {mediaPlaceholders.map((m) => (
                <Item key={`dup-${m}`} name={m} />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
