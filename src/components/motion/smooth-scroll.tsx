"use client";

import { useEffect } from "react";

/**
 * Lenis smooth scroll, loaded on demand for fine pointers with motion allowed. Touch devices and
 * reduced motion keep native scrolling and never download Lenis (D-016).
 */
export function SmoothScroll() {
  useEffect(() => {
    const mq = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!mq.matches) return;
    let destroy = () => {};
    let cancelled = false;
    import("lenis").then(({ default: Lenis }) => {
      if (cancelled) return;
      const lenis = new Lenis({ lerp: 0.1, autoRaf: true, anchors: { offset: -80 } });
      (window as Window & { __lenis?: unknown }).__lenis = lenis;
      destroy = () => lenis.destroy();
    });
    return () => {
      cancelled = true;
      destroy();
    };
  }, []);
  return null;
}
