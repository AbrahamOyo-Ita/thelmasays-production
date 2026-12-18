import { mediaPlaceholders } from "@/content/demo";
import { DemoLabel } from "@/components/ui/labels";

/** Slow infinite marquee, pauses on hover and focus. Static wrap under reduced motion. Logos pending approval (Q4). */
export function ProofMarquee() {
  const Item = ({ name }: { name: string }) => (
    <li className="flex shrink-0 items-center gap-3 font-display text-[1.625rem] italic text-grey-500">
      <span aria-hidden="true" className="size-2 rotate-45 bg-pink-300" />
      {name}
    </li>
  );
  return (
    <section aria-labelledby="proof-title" className="border-y hairline py-10">
      <div className="container-x mb-6 flex items-center justify-between gap-4">
        <h2 id="proof-title" className="eyebrow font-sans text-grey-500">
          As seen and heard on
        </h2>
        <DemoLabel />
      </div>
      <div className="marquee overflow-hidden">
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
    </section>
  );
}
