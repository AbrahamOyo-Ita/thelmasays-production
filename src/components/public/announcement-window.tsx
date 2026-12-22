"use client";

import { useEffect, useState } from "react";

/**
 * Keeps a cached page honest about the banner window: shows or hides at the exact start and end times,
 * even when the HTML was rendered earlier (WEB-013).
 */
export function AnnouncementWindow({ starts, ends, initial, children }: { starts: string; ends: string; initial: boolean; children: React.ReactNode }) {
  const [on, setOn] = useState(initial);
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      setOn((!starts || now >= Date.parse(starts)) && (!ends || now < Date.parse(ends)));
    };
    check();
    const t = window.setInterval(check, 60_000);
    return () => window.clearInterval(t);
  }, [starts, ends]);
  return on ? <>{children}</> : null;
}
