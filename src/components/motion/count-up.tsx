"use client";

import { animate, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Counts up once when in view. Server HTML holds the final number, so no-JS and crawlers see the real value.
 * Under reduced motion it never animates.
 */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const [display, setDisplay] = useState(value);
  const armed = useRef(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = ref.current;
    if (reduce || !el) return;
    const r = el.getBoundingClientRect();
    if (r.top > window.innerHeight) {
      armed.current = true;
      setDisplay(0);
    }
  }, []);

  useEffect(() => {
    if (!inView || !armed.current) return;
    const controls = animate(0, value, { duration: 1.6, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setDisplay(Math.round(v)) });
    return () => controls.stop();
  }, [inView, value]);

  return (
    <span ref={ref} className="tabular">
      <span aria-hidden="true">
        {display.toLocaleString("en-NG")}
        {suffix}
      </span>
      <span className="sr-only">
        {value.toLocaleString("en-NG")}
        {suffix}
      </span>
    </span>
  );
}
