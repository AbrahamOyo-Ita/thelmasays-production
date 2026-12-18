"use client";

import { m, useReducedMotion, useScroll, useTransform } from "motion/react";
import type { ReactNode } from "react";

/** Subtle scroll parallax, capped at 8% travel. Static under reduced motion. */
export function Parallax({ children, travel = 8, className }: { children: ReactNode; travel?: number; className?: string }) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 900], ["0%", `${Math.min(travel, 8)}%`]);
  return (
    <m.div className={className} style={reduce ? undefined : { y }}>
      {children}
    </m.div>
  );
}
