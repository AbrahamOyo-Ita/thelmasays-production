import { PageHero } from "./page-hero";
import { ButtonLink } from "@/components/ui/button";

export function ComingSoon({ label, title, intro, when }: { label: string; title: (string | { em: string })[]; intro: string; when: string }) {
  return (
    <PageHero index="00" label={label} title={title} intro={intro}>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <ButtonLink href="/contact" size="lg" arrow>
          Get in touch
        </ButtonLink>
        <span className="text-small text-grey-500">{when}</span>
      </div>
    </PageHero>
  );
}
