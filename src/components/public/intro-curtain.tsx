"use client";

import { useEffect } from "react";

/** D-009: CSS drives the animation. This only remembers that it has played this session. */
export function IntroCurtain() {
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        sessionStorage.setItem("ts-intro", "1");
      } catch {}
      document.documentElement.classList.add("intro-seen");
    }, 2400);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="intro-curtain on-dark" aria-hidden="true">
      <div className="flex flex-col items-center gap-4">
        <span className="wordmark font-display text-[clamp(2.5rem,6vw,5rem)] leading-none tracking-[-0.03em]">
          Thelma<em className="serif-em">Says</em>
        </span>
        <span className="rule block h-px w-24 bg-pink-300" />
      </div>
    </div>
  );
}
