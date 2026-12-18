"use client";

import { usePathname } from "next/navigation";
import { ViewTransition, useState } from "react";

const supportsVT = () => typeof document !== "undefined" && "startViewTransition" in document;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Route wipe. View Transitions API browsers: the keyed <ViewTransition> makes React start a view transition
 * on each navigation and globals.css draws the burgundy wipe. Others: a CSS fallback panel lifts off the new page.
 * Reduced motion: neither runs.
 */
export function PageWipe() {
  const pathname = usePathname();
  const [prevPath, setPrevPath] = useState(pathname);
  const [fallbackKey, setFallbackKey] = useState<string | null>(null);

  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (!supportsVT() && !reduced()) setFallbackKey(pathname);
  }

  return (
    <>
      <ViewTransition key={pathname}>
        <span hidden />
      </ViewTransition>
      {fallbackKey && <div key={fallbackKey} aria-hidden="true" className="wipe-fallback" onAnimationEnd={() => setFallbackKey(null)} />}
    </>
  );
}
