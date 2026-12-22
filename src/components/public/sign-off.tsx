import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";
import { EmText } from "./cms/headline";

/** Large serif sign-off that scales in as you reach the end of the page (CSS scroll-driven, see .sign-off). */
export function SignOff({ text, cta }: { text: string; cta: { label: string; href: string } }) {
  return (
    <div className="flex flex-col items-start gap-10">
      <p className="sign-off font-display text-display text-white">
        <EmText text={text} />
      </p>
      <Magnetic>
        <ButtonLink href={cta.href} variant="inverse" size="lg" arrow>
          {cta.label}
        </ButtonLink>
      </Magnetic>
    </div>
  );
}
