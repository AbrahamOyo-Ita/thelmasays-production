"use client";

import { m, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { personalServices, type Tint } from "@/content/demo";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { AbstractArt } from "./abstract-art";

const bg: Record<Tint, string> = {
  pink: "bg-pink-100 text-grey-950",
  burgundy: "on-dark bg-burgundy-900 text-white",
  porcelain: "bg-porcelain text-grey-950 shadow-[inset_0_0_0_1px_var(--color-grey-200)]",
  blush: "bg-pink-50 text-grey-950",
  wine: "on-dark bg-burgundy-700 text-white",
  rose: "bg-pink-300 text-grey-950",
};
const isDark = (t: Tint) => t === "burgundy" || t === "wine";

/** Services stack and slide over each other on scroll (CSS sticky + Motion scale). A plain list under reduced motion. */
export function StackedServices() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const n = personalServices.length;
  return (
    <div ref={ref} className="container-x flex flex-col gap-6 pb-[var(--section-y)] md:gap-10">
      {personalServices.map((s, i) => (
        <Card key={s.id} i={i} n={n} progress={scrollYProgress} reduce={!!reduce} service={s} />
      ))}
    </div>
  );
}

function Card({ i, n, progress, reduce, service: s }: { i: number; n: number; progress: MotionValue<number>; reduce: boolean; service: (typeof personalServices)[number] }) {
  const scale = useTransform(progress, [i / n, 1], [1, 1 - (n - 1 - i) * 0.045]);
  const dark = isDark(s.tint);
  return (
    <section
      id={s.id}
      aria-labelledby={`${s.id}-title`}
      className="sticky scroll-mt-24 motion-reduce:static"
      style={{ top: `calc(var(--header-h) + ${i * 28}px)` }}
    >
      <m.div style={reduce ? undefined : { scale, transformOrigin: "top center" }} className={cn("grid overflow-hidden rounded-media md:min-h-[34rem] md:grid-cols-12", bg[s.tint])}>
        <div className="flex flex-col justify-between gap-10 p-8 md:col-span-7 md:p-14">
          <div className="flex items-center justify-between">
            <span className={cn("tabular font-display text-[1.25rem]", dark ? "text-pink-300" : "text-burgundy-700")}>{s.index}</span>
            <span className={cn("eyebrow", dark ? "text-pink-100" : "text-grey-700")}>Request a quote</span>
          </div>
          <div>
            <h2 id={`${s.id}-title`} className="text-display">
              {s.name}
            </h2>
            <p className={cn("mt-5 max-w-[32ch] text-lead", dark ? "text-pink-100" : "text-grey-700")}>{s.promise}</p>
            <ul className={cn("mt-8 space-y-2 border-t pt-6", dark ? "border-white/15" : "border-grey-300/60")}>
              {s.points.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span aria-hidden="true" className={cn("mt-2.5 size-1.5 shrink-0 rotate-45", dark ? "bg-pink-300" : "bg-pink-500")} />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <ButtonLink href={`/contact?need=${s.id}`} variant={dark ? "inverse" : "primary"} size="lg" arrow>
              {s.cta}
            </ButtonLink>
          </div>
        </div>
        <div className="relative hidden md:col-span-5 md:block">
          <AbstractArt tint={s.tint} variant={(["arch", "orb", "bands", "arch"] as const)[i] ?? "arch"} />
        </div>
      </m.div>
    </section>
  );
}
