"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { businesses, type Tint } from "@/content/demo";
import { cn } from "@/lib/cn";
import { SectionLabel } from "@/components/ui/labels";
import { SplitWords } from "@/components/motion/split-words";
import { AbstractArt } from "./abstract-art";

const dark: Tint[] = ["burgundy", "wine"];
const cardBg: Record<Tint, string> = {
  pink: "bg-pink-100",
  burgundy: "bg-burgundy-900",
  porcelain: "bg-porcelain",
  blush: "bg-pink-50",
  wine: "bg-burgundy-700",
  rose: "bg-pink-300",
};
const variants = ["arch", "orb", "bands"] as const;

/**
 * Desktop (1024+, motion allowed): pinned horizontal scroll driven by GSAP ScrollTrigger, loaded lazily.
 * Mobile: native snap carousel. Reduced motion on desktop: a plain grid.
 */
export function Businesses() {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    if (!mq.matches || !section.current || !track.current) return;
    let cleanup = () => {};
    let cancelled = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled || !section.current || !track.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const el = track.current;
      el.dataset.pinned = "";
      const distance = () => el.scrollWidth - el.clientWidth;
      const ctx = gsap.context(() => {
        gsap.to(el, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: section.current,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
            anticipatePin: 1,
          },
        });
      }, section);
      cleanup = () => {
        ctx.revert();
        delete el.dataset.pinned;
      };
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <section ref={section} id="businesses" aria-labelledby="biz-title" className="relative overflow-hidden bg-white py-[var(--section-y)] lg:flex lg:min-h-svh lg:flex-col lg:justify-center">
      <div className="container-x mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <SectionLabel index="01">Businesses</SectionLabel>
          <SplitWords as="h2" id="biz-title" className="mt-6 max-w-[14ch] text-h1 text-grey-950" parts={["One standard, ", { em: "many" }, " doors."]} />
        </div>
        <p className="max-w-sm text-grey-700" data-reveal>
          Each business runs on its own, with Thelma&apos;s eye on every detail. Pick the door that fits what you need today.
        </p>
      </div>

      <ul
        ref={track}
        className={cn(
          "rail flex gap-4 overflow-x-auto px-[var(--gutter)] pb-4 md:gap-6",
          "lg:overflow-visible lg:data-[pinned]:will-change-transform",
          "motion-reduce:lg:grid motion-reduce:lg:grid-cols-3 motion-reduce:lg:overflow-visible",
        )}
        aria-label="Businesses"
      >
        {businesses.map((b, i) => {
          const isDark = dark.includes(b.tint);
          return (
            <li
              key={b.slug}
              className={cn(
                "group relative flex w-[84vw] shrink-0 flex-col overflow-hidden rounded-media sm:w-[66vw] md:w-[52vw] lg:w-[min(46rem,58vw)] lg:flex-row motion-reduce:lg:w-auto motion-reduce:lg:flex-col",
                cardBg[b.tint],
                isDark ? "on-dark text-white" : "text-grey-950",
              )}
            >
              <div className="flex flex-1 flex-col justify-between gap-10 p-7 md:p-10">
                <div className="flex items-center justify-between">
                  <span className={cn("eyebrow", isDark ? "text-pink-100" : "text-grey-700")}>{b.kind}</span>
                  <span className={cn("tabular text-small", isDark ? "text-pink-300" : "text-burgundy-700")}>
                    {String(i + 1).padStart(2, "0")} / {String(businesses.length).padStart(2, "0")}
                  </span>
                </div>
                <div>
                  <h3 className="text-h2">{b.name}</h3>
                  <p className={cn("mt-4 max-w-[30ch]", isDark ? "text-pink-100" : "text-grey-700")}>{b.line}</p>
                  <Link
                    href={b.cta.href}
                    className={cn(
                      "mt-8 inline-flex min-h-11 items-center gap-2 border-b pb-1 font-semibold transition-[gap] duration-[200ms] hover:gap-3",
                      isDark ? "border-pink-300 text-white" : "border-burgundy-700 text-burgundy-700",
                    )}
                  >
                    {b.cta.label}
                    <span aria-hidden="true">→</span>
                    <span className="sr-only">: {b.name}</span>
                  </Link>
                </div>
              </div>
              <div className="relative aspect-[5/4] lg:aspect-auto lg:w-[42%] motion-reduce:lg:aspect-[5/4] motion-reduce:lg:w-auto">
                <AbstractArt tint={b.tint} variant={variants[i % 3]} className="transition-transform duration-[800ms] ease-out group-hover:scale-[1.03]" />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
