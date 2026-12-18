"use client";

import { ReactLenis } from "lenis/react";
import { useMediaQuery } from "@/hooks/use-media-query";

/** Lenis smooth scroll. Off for reduced motion and for coarse pointers (native touch scroll is better). */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const enabled = useMediaQuery("(pointer: fine) and (prefers-reduced-motion: no-preference)");
  if (!enabled) return <>{children}</>;
  return (
    <ReactLenis root options={{ lerp: 0.1, wheelMultiplier: 1, anchors: { offset: -80 } }}>
      {children}
    </ReactLenis>
  );
}
