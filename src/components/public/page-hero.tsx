import { SplitWords } from "@/components/motion/split-words";
import { SectionLabel } from "@/components/ui/labels";

type Part = string | { em: string };

/** Inner-page hero: H1 is in first paint (word split animates transform only). */
export function PageHero({ index, label, title, intro, children }: { index: string; label: string; title: Part[]; intro?: string; children?: React.ReactNode }) {
  return (
    <section className="pt-10 pb-[var(--section-y)] md:pt-20">
      <div className="container-x">
        <SectionLabel index={index}>{label}</SectionLabel>
        <SplitWords as="h1" mode="intro" className="mt-8 max-w-[18ch] text-display text-grey-950" parts={title} />
        {intro && (
          <p className="mt-8 max-w-[38rem] text-lead text-grey-700" data-reveal>
            {intro}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}
