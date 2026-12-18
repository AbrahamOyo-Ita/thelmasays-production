"use client";

import { useEffect, useRef } from "react";

/**
 * Counts up once when in view. Server HTML holds the final number, so no-JS and crawlers see it.
 * Writes to the DOM directly (no re-renders), never animates under reduced motion.
 */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already visible: leave the real value
    const fmt = (n: number) => `${n.toLocaleString("en-NG")}${suffix}`;
    el.textContent = fmt(0);
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const dur = 1600;
        const step = (t: number) => {
          const p = Math.min(1, (t - start) / dur);
          const eased = 1 - Math.pow(1 - p, 4);
          el.textContent = fmt(Math.round(value * eased));
          if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, suffix]);
  return (
    <span className="tabular">
      <span ref={ref} aria-hidden="true">
        {value.toLocaleString("en-NG")}
        {suffix}
      </span>
      <span className="sr-only">
        {value.toLocaleString("en-NG")}
        {suffix}
      </span>
    </span>
  );
}
