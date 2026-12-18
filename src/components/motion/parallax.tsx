import type { ReactNode } from "react";

/** Scroll parallax (max 8% travel) with CSS scroll-driven animation. No JS. Static where unsupported or reduced motion. */
export function Parallax({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`parallax ${className ?? ""}`}>{children}</div>;
}
