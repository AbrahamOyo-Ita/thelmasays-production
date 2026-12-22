import { DemoLabel } from "@/components/ui/labels";
import type { BlockOf } from "@/domain/cms/blocks";

/** Slow infinite marquee, pauses on hover and focus. Static wrap under reduced motion. */
export function ProofMarquee({ block }: { block: BlockOf<"proof_strip"> }) {
  const Item = ({ name }: { name: string }) => (
    <li className="flex shrink-0 items-center gap-3 font-display text-[1.625rem] italic text-grey-500">
      <span aria-hidden="true" className="size-2 rotate-45 bg-pink-300" />
      {name}
    </li>
  );
  return (
    <section aria-labelledby={`${block.id}-title`} className="border-y hairline py-10">
      <div className="container-x mb-6 flex items-center justify-between gap-4">
        <h2 id={`${block.id}-title`} className="eyebrow font-sans text-grey-500">
          {block.heading}
        </h2>
        {block.demo && <DemoLabel />}
      </div>
      <div className="marquee overflow-hidden">
        <div className="flex">
          <ul className="marquee-track">
            {block.items.map((m, i) => (
              <Item key={`${i}-${m}`} name={m} />
            ))}
          </ul>
          <ul className="marquee-track" aria-hidden="true">
            {block.items.map((m, i) => (
              <Item key={`dup-${i}-${m}`} name={m} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
