import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";
import { Parallax } from "@/components/motion/parallax";
import { PortraitSlot } from "./art";

/**
 * Fits the first viewport on every device: eyebrow, headline, line, both CTAs and the portrait are all
 * visible without scrolling (360x640 up to 1920x1080). The headline scales with both width and height.
 * LCP is the H1: in server HTML and painted in the first frame (D-009, D-017).
 */
export function Hero() {
  const lines: React.ReactNode[] = [
    "When Thelma",
    "says it,",
    <>
      it gets <em className="serif-em">done.</em>
    </>,
  ];
  return (
    <section aria-labelledby="hero-title" className="hero relative overflow-clip">
      <div className="container-x grid h-full grid-cols-1 gap-y-5 pt-3 pb-4 lg:grid-cols-12 lg:gap-x-8 lg:pt-6 lg:pb-8">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="hero-fade eyebrow mb-4 flex items-center gap-3 text-grey-500 lg:mb-8" style={{ ["--i" as string]: 0 }}>
            <span className="h-px w-8 bg-pink-500" aria-hidden="true" />
            Thelma Benson
          </p>
          <h1 id="hero-title" className="hero-title font-display text-grey-950">
            {lines.map((l, i) => (
              <span key={i} className="hero-line">
                <span style={{ ["--i" as string]: i }}>{l}</span>
              </span>
            ))}
          </h1>
          <p className="hero-fade mt-4 max-w-[34rem] text-body text-grey-700 lg:mt-8 lg:text-lead" style={{ ["--i" as string]: 1 }}>
            Entrepreneur, speaker and host. Book her for your stage, trust her teams with your space, or join the women she is
            raising up.
          </p>
          <div className="hero-fade mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 lg:mt-10 lg:gap-3" style={{ ["--i" as string]: 2 }}>
            <Magnetic>
              <ButtonLink href="/work-with-thelma" size="lg" arrow className="min-h-12 px-6 lg:min-h-14 lg:px-7">
                Work with Thelma
              </ButtonLink>
            </Magnetic>
            <ButtonLink href="#businesses" size="lg" variant="ghost" className="min-h-12 px-3 lg:min-h-14 lg:px-5">
              Explore businesses
            </ButtonLink>
          </div>
        </div>
        <div className="hero-media relative min-h-0 lg:col-span-5">
          <Parallax className="h-full">
            <div className="hero-portrait relative h-full overflow-hidden rounded-media">
              <PortraitSlot name="hero" alt="Portrait of Thelma Benson" priority tint="blush" variant="arch" />
            </div>
          </Parallax>
          <p className="hero-fade absolute top-4 right-5 left-5 hidden justify-between text-micro text-grey-700 lg:flex" style={{ ["--i" as string]: 3 }}>
            <span className="eyebrow text-[0.625rem]">Calabar, Nigeria</span>
            <span className="tabular">N° 01</span>
          </p>
        </div>
      </div>
    </section>
  );
}
