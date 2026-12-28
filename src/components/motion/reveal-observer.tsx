"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * One IntersectionObserver for the whole page. Marks [data-reveal], [data-split] and
 * [data-image-reveal] elements with [data-in] when they enter. CSS does the animation.
 * Cheaper than one motion component per element, and content stays visible without JS.
 */
export function RevealObserver() {
  const pathname = usePathname();
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-in]),[data-split]:not([data-in]),[data-image-reveal]:not([data-in])");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.setAttribute("data-in", ""));
      return;
    }
    // [data-image-reveal] starts as clip-path: inset(100%), which Chrome counts as never intersecting.
    // Watch its unclipped parent instead and reveal every element mapped to it.
    const targets = new Map<Element, HTMLElement[]>();
    els.forEach((el) => {
      const watched = el.hasAttribute("data-image-reveal") && el.parentElement ? el.parentElement : el;
      targets.set(watched, [...(targets.get(watched) ?? []), el]);
    });
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            targets.get(e.target)?.forEach((el) => el.setAttribute("data-in", ""));
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.01 },
    );
    targets.forEach((_, watched) => io.observe(watched));
    // Tells the pre-paint script in app/layout.tsx that reveals are live, so it keeps the hidden start states.
    document.documentElement.setAttribute("data-reveal-ready", "");
    return () => io.disconnect();
  }, [pathname]);
  return null;
}
