"use client";

import { useEffect, useRef } from "react";

/** Small custom cursor, desktop fine pointer only. Grows over links and buttons. Vanilla rAF (D-016). */
export function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    let tx = -100, ty = -100, x = -100, y = -100, raf = 0;
    const tick = () => {
      x += (tx - x) * 0.25;
      y += (ty - y) * 0.25;
      el.style.transform = `translate3d(${x - 18}px, ${y - 18}px, 0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      // Appear only once the pointer has moved, starting where it is (never parked in a corner).
      if (el.style.display === "none") {
        x = tx;
        y = ty;
        el.style.display = "block";
      }
      const t = e.target as Element | null;
      el.dataset.big = t?.closest("a,button,[role=button],label,summary") ? "1" : "";
      raf ||= requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, []);
  return (
    <div ref={ref} aria-hidden="true" className="cursor-dot pointer-events-none fixed top-0 left-0 z-[90] hidden size-9" style={{ display: "none" }}>
      <span className="block size-full scale-[0.28] rounded-full bg-pink-500 opacity-90 mix-blend-multiply transition-[transform,opacity] duration-[200ms] ease-out [[data-big='1']>&]:scale-[1.6] [[data-big='1']>&]:opacity-35" />
    </div>
  );
}
