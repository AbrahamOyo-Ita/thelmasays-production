import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";
import { Parallax } from "@/components/motion/parallax";
import type { BlockOf } from "@/domain/cms/blocks";
import type { ResolvedMedia } from "@/domain/cms/media-types";
import { EmText } from "./cms/headline";
import { CmsImage } from "./cms/media";

/**
 * Fits the first viewport on every device: eyebrow, headline, line, both CTAs and the portrait are all
 * visible without scrolling (360x640 up to 1920x1080). The headline scales with both width and height.
 * LCP is the H1: in server HTML and painted in the first frame (D-009, D-017). Content from the CMS (WEB-001).
 */
export function Hero({ block, portrait }: { block: BlockOf<"hero">; portrait: ResolvedMedia | null }) {
  return (
    <section aria-labelledby="hero-title" className="hero relative overflow-clip">
      <div className="container-x grid h-full grid-cols-1 gap-y-5 pt-3 pb-4 lg:grid-cols-12 lg:gap-x-8 lg:pt-6 lg:pb-8">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="hero-fade eyebrow mb-4 flex items-center gap-3 text-grey-500 lg:mb-8" style={{ ["--i" as string]: 0 }}>
            <span className="h-px w-8 bg-pink-500" aria-hidden="true" />
            {block.eyebrow}
          </p>
          <h1 id="hero-title" className="hero-title font-display text-grey-950">
            {block.lines.map((l, i) => (
              <span key={i} className="hero-line">
                <span style={{ ["--i" as string]: i }}>
                  <EmText text={l} />
                </span>
              </span>
            ))}
          </h1>
          <p className="hero-fade mt-4 max-w-[34rem] text-body text-grey-700 lg:mt-8 lg:text-lead" style={{ ["--i" as string]: 1 }}>
            {block.intro}
          </p>
          <div className="hero-fade mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 lg:mt-10 lg:gap-3" style={{ ["--i" as string]: 2 }}>
            <Magnetic>
              <ButtonLink href={block.primary.href} size="lg" arrow className="min-h-12 px-6 lg:min-h-14 lg:px-7">
                {block.primary.label}
              </ButtonLink>
            </Magnetic>
            {block.secondary.label && block.secondary.href && (
              <ButtonLink href={block.secondary.href} size="lg" variant="ghost" className="min-h-12 px-3 lg:min-h-14 lg:px-5">
                {block.secondary.label}
              </ButtonLink>
            )}
          </div>
        </div>
        <div className="hero-media relative min-h-0 lg:col-span-5">
          {/* Light behind her and a fine echo of the arch: depth without decoration on the photo itself. */}
          <div aria-hidden="true" className="hero-halo pointer-events-none absolute -bottom-16 -left-24 hidden h-[70%] w-[90%] lg:block" />
          <div aria-hidden="true" className="hero-echo hero-fade pointer-events-none absolute inset-0 hidden translate-x-5 -translate-y-5 border border-pink-300 lg:block" style={{ ["--i" as string]: 3 }} />
          <Parallax className="relative h-full">
            <div className="hero-portrait relative h-full overflow-hidden">
              <CmsImage media={portrait} tint="blush" variant="arch" priority sizes="(min-width: 1024px) 40vw, 100vw" />
            </div>
          </Parallax>
        </div>
      </div>
    </section>
  );
}
