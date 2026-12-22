import { PageHero } from "./page-hero";
import { ButtonLink } from "@/components/ui/button";
import type { Part } from "@/domain/cms/text";

export function ComingSoon({ index = "00", label, title, intro, when, cta = { label: "Get in touch", href: "/contact" } }: { index?: string; label: string; title: Part[]; intro: string; when: string; cta?: { label: string; href: string } }) {
  return (
    <PageHero index={index} label={label} title={title} intro={intro}>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        {cta.label && cta.href && (
          <ButtonLink href={cta.href} size="lg" arrow>
            {cta.label}
          </ButtonLink>
        )}
        {when && <span className="text-small text-grey-500">{when}</span>}
      </div>
    </PageHero>
  );
}
