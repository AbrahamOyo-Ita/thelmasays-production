import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";
import { Parallax } from "@/components/motion/parallax";
import { PortraitSlot } from "./art";

/**
 * LCP is the H1. It is in the server HTML and painted in the first frame (under the curtain on first visit).
 * Lines rise from their masks as the curtain lifts; see globals.css (D-009).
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
    <section aria-labelledby="hero-title" className="relative overflow-clip pt-8 pb-[var(--section-y)] md:pt-14">
      <div className="container-x grid-12 items-end gap-y-12">
        <div className="col-span-12 lg:col-span-7">
          <p className="hero-fade eyebrow mb-8 flex items-center gap-3 text-grey-500" style={{ ["--i" as string]: 0 }}>
            <span className="h-px w-8 bg-pink-500" aria-hidden="true" />
            Thelma Benson
          </p>
          <h1 id="hero-title" className="font-display text-hero text-grey-950">
            {lines.map((l, i) => (
              <span key={i} className="hero-line">
                <span style={{ ["--i" as string]: i }}>{l}</span>
              </span>
            ))}
          </h1>
          <p className="hero-fade mt-8 max-w-[34rem] text-lead text-grey-700" style={{ ["--i" as string]: 1 }}>
            Entrepreneur, speaker and host. Book her for your stage, trust her teams with your space, or join the women she is
            raising up.
          </p>
          <div className="hero-fade mt-10 flex flex-wrap items-center gap-3" style={{ ["--i" as string]: 2 }}>
            <Magnetic>
              <ButtonLink href="/work-with-thelma" size="lg" arrow>
                Work with Thelma
              </ButtonLink>
            </Magnetic>
            <ButtonLink href="#businesses" size="lg" variant="ghost">
              Explore businesses
            </ButtonLink>
          </div>
        </div>
        <div className="relative col-span-12 lg:col-span-5">
          <Parallax>
            <div className="hero-portrait relative aspect-[4/5] overflow-hidden rounded-media">
              <PortraitSlot name="hero" alt="Portrait of Thelma Benson" priority tint="blush" variant="arch" />
            </div>
          </Parallax>
          <p className="hero-fade mt-4 flex justify-between text-micro text-grey-500" style={{ ["--i" as string]: 3 }}>
            <span className="eyebrow text-[0.625rem]">Calabar, Nigeria</span>
            <span className="tabular">N° 01</span>
          </p>
        </div>
      </div>
    </section>
  );
}
