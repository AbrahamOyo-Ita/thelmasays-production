"use client";

import { AnimatePresence, m } from "motion/react";
import { usePathname } from "next/navigation";
import { ViewTransition, useState } from "react";
import { REDUCED_MOTION, useMediaQuery } from "@/hooks/use-media-query";

const supportsVT = () => typeof document !== "undefined" && "startViewTransition" in document;

/**
 * Route wipe. Browsers with the View Transitions API get the CSS wipe in globals.css:
 * the keyed <ViewTransition> boundary below makes React start a view transition on each navigation.
 * Other browsers get a Motion fallback: a burgundy panel that lifts off the new page.
 * Reduced motion: neither runs.
 */
export function PageWipe() {
  const pathname = usePathname();
  const reduce = useMediaQuery(REDUCED_MOTION);
  const [prevPath, setPrevPath] = useState(pathname);
  const [fallbackKey, setFallbackKey] = useState<string | null>(null);

  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (!supportsVT() && !reduce) setFallbackKey(pathname);
  }

  return (
    <>
      <ViewTransition key={pathname}>
        <span hidden />
      </ViewTransition>
      <AnimatePresence>
        {fallbackKey && (
          <m.div
            key={fallbackKey}
            aria-hidden="true"
            className="fixed inset-0 z-[95] bg-burgundy-900"
            style={{ transformOrigin: "top" }}
            initial={{ scaleY: 1 }}
            animate={{ scaleY: 0 }}
            transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
            onAnimationComplete={() => setFallbackKey(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
