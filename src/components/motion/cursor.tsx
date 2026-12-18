"use client";

import { m, useMotionValue, useSpring } from "motion/react";
import { useEffect, useState } from "react";
import { FINE_POINTER_MOTION, useMediaQuery } from "@/hooks/use-media-query";

/** Small custom cursor. Desktop with a fine pointer only. Grows over links and buttons. Native cursor stays visible. */
export function Cursor() {
  const on = useMediaQuery(FINE_POINTER_MOTION);
  const [big, setBig] = useState(false);
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const sx = useSpring(x, { stiffness: 500, damping: 40, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 500, damping: 40, mass: 0.4 });

  useEffect(() => {
    if (!on) return;
    const move = (e: PointerEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
      const t = e.target as Element | null;
      setBig(!!t?.closest("a,button,[role=button],label,summary"));
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [on, x, y]);

  if (!on) return null;
  return (
    <m.div
      aria-hidden="true"
      className="cursor-dot pointer-events-none fixed top-0 left-0 z-[90] rounded-full bg-pink-500 mix-blend-multiply"
      style={{ x: sx, y: sy, translateX: "-50%", translateY: "-50%", width: 36, height: 36 }}
      initial={false}
      animate={{ scale: big ? 1.6 : 0.28, opacity: big ? 0.35 : 0.9 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
    />
  );
}
