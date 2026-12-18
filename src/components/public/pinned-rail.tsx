"use client";

import { useEffect } from "react";

/** Lazy-loads GSAP ScrollTrigger only on desktop with motion allowed, then pins the section and scrubs the track. */
export function PinnedRail({ sectionId, trackId }: { sectionId: string; trackId: string }) {
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    const section = document.getElementById(sectionId);
    const track = document.getElementById(trackId);
    if (!mq.matches || !section || !track) return;
    let cleanup = () => {};
    let cancelled = false;
    Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      track.dataset.pinned = "";
      const distance = () => track.scrollWidth - track.clientWidth;
      const ctx = gsap.context(() => {
        gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: { trigger: section, start: "top top", end: () => `+=${distance()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 },
        });
      }, section);
      cleanup = () => {
        ctx.revert();
        delete track.dataset.pinned;
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [sectionId, trackId]);
  return null;
}
