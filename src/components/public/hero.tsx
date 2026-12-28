import Link from "next/link";
import type { CSSProperties } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";
import { PortraitSlot } from "./art";

/** Real businesses (D-066 social proof): initials only, so nothing is invented. */
const doors = [
  { k: "CC", name: "Crystal Clean", tone: "bg-pink-100 text-burgundy-700" },
  { k: "RA", name: "Recruitment Academy", tone: "bg-burgundy-700 text-white" },
  { k: "TR", name: "Training", tone: "bg-pink-300 text-burgundy-900" },
  { k: "HH", name: "HerHaven", tone: "bg-burgundy-900 text-pink-100" },
];

const actions = [
  {
    href: "#featured-work",
    label: "Watch Friday Turnup on Unical Radio",
    icon: <path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none" />,
  },
  {
    href: "/work-with-thelma#speaking",
    label: "Book Thelma to speak",
    icon: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </>
    ),
  },
  {
    href: "/herhaven",
    label: "Explore HerHaven",
    icon: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />,
  },
];

/**
 * D-066 "Hello, I'm Thelma". Three parts in one calm row: her name, her portrait in a soft card with quick actions,
 * and what she stands for with real proof. Feminine through colour and the serif accent, modern through structure.
 * Phones stack name, portrait, then the button, so every link fits the first screen (360x640 up).
 * LCP is the H1 or the portrait: both paint in the first frame (D-009, D-017).
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="hero relative">
      <div aria-hidden="true" className="hero-glow" />
      <div className="hero-grid container-x relative">
        <div className="hero-left">
          <div className="hero-intro">
            <p className="text-lead text-grey-700">Hello, I&apos;m</p>
            <h1 id="hero-title" className="hero-name mt-1 text-grey-950">
              Thelma <em className="serif-em hero-surname">Benson</em>
            </h1>
          </div>
          <p className="hero-copy hero-fade max-w-[26rem] text-grey-700" style={{ "--i": 1 } as CSSProperties}>
            She builds businesses that look after people, and a community that lifts women up. Book her, hire her teams, or join in.
          </p>
          <div className="hero-cta hero-fade flex flex-wrap items-center gap-3" style={{ "--i": 2 } as CSSProperties}>
            <Magnetic>
              <ButtonLink href="/work-with-thelma" size="lg" arrow>
                Work with Thelma
              </ButtonLink>
            </Magnetic>
          </div>
        </div>

        <div className="hero-card">
          <div className="hero-portrait relative overflow-hidden">
            <PortraitSlot name="hero" alt="Portrait of Thelma Benson" priority tint="blush" variant="arch" focus="50% 14%" sizes="(min-width: 1024px) 27rem, 86vw" />
            <ul className="hero-actions absolute top-1/2 right-3 flex -translate-y-1/2 flex-col gap-2.5" aria-label="Quick links">
              {actions.map((a, i) => (
                <li key={a.href} style={{ "--i": i } as CSSProperties}>
                  <Link href={a.href} aria-label={a.label} title={a.label} className="hero-action grid size-11 place-items-center rounded-full text-burgundy-900">
                    <svg viewBox="0 0 24 24" className="size-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {a.icon}
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <Link href="/work-with-thelma" className="hero-status flex min-h-11 items-center justify-center gap-2.5 text-small font-semibold text-grey-950">
            <span aria-hidden="true" className="live-dot relative size-2 rounded-full bg-pink-500" />
            Now booking talks and hosting
          </Link>
        </div>

        <div className="hero-right hero-fade" style={{ "--i": 2 } as CSSProperties}>
          <p className="flex gap-3 text-lead leading-snug text-grey-500">
            <span aria-hidden="true" className="w-px shrink-0 bg-grey-300" />
            <span>
              Entrepreneur, speaker
              <br />
              and host in Calabar
            </span>
          </p>
          <p className="hero-tagline mt-6 text-grey-950">
            When she says it, <em className="serif-em">it gets done.</em>
          </p>
          <div className="mt-8 flex items-center gap-4">
            <ul className="flex" aria-hidden="true">
              {doors.map((d) => (
                <li key={d.k} title={d.name} className={`-ml-2 grid size-11 place-items-center rounded-full text-micro font-bold ring-[3px] ring-white first:ml-0 ${d.tone}`}>
                  {d.k}
                </li>
              ))}
              <li className="-ml-2 grid size-11 place-items-center rounded-full bg-grey-950 text-micro font-bold text-white ring-[3px] ring-white">+5</li>
            </ul>
            <p className="leading-tight">
              <span className="tabular block text-h3 font-semibold text-grey-950">9 businesses</span>
              <span className="block text-small text-grey-500">One standard, many doors</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
