import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";

/** Large serif sign-off that scales in as you reach the end of the page (CSS scroll-driven, see .sign-off). */
export function SignOff() {
  return (
    <div className="flex flex-col items-start gap-10">
      <p className="sign-off font-display text-display text-white">
        Let&apos;s build something <em className="serif-em">together.</em>
      </p>
      <Magnetic>
        <ButtonLink href="/contact" variant="inverse" size="lg" arrow>
          Start a conversation
        </ButtonLink>
      </Magnetic>
    </div>
  );
}
