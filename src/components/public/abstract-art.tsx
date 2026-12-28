import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import type { Tint } from "@/content/demo";

/**
 * Placeholder imagery, drawn as light on a stage (D-063): no photos of real people (Sprint 0 rule).
 * arch: a spotlight cone onto a pool of light. orb: a stage-light bloom over the horizon. bands: curtain folds.
 * Pure CSS gradients plus grain, so it costs nothing to paint and scales to any slot. Decorative, so aria-hidden.
 */
const tints: Record<Tint, { bg: string; light: string; floor: string; deep: string }> = {
  pink: { bg: "var(--color-pink-100)", light: "var(--color-white)", floor: "var(--color-pink-300)", deep: "var(--color-pink-300)" },
  burgundy: { bg: "var(--color-burgundy-900)", light: "var(--color-pink-300)", floor: "var(--color-pink-500)", deep: "var(--color-burgundy-700)" },
  porcelain: { bg: "var(--color-porcelain)", light: "var(--color-white)", floor: "var(--color-pink-100)", deep: "var(--color-grey-200)" },
  blush: { bg: "var(--color-pink-50)", light: "var(--color-white)", floor: "var(--color-pink-300)", deep: "var(--color-pink-100)" },
  wine: { bg: "var(--color-burgundy-700)", light: "var(--color-pink-300)", floor: "var(--color-pink-500)", deep: "var(--color-burgundy-900)" },
  rose: { bg: "var(--color-pink-300)", light: "var(--color-pink-50)", floor: "var(--color-burgundy-500)", deep: "var(--color-pink-500)" },
};

export function AbstractArt({ tint = "pink", variant = "arch", className }: { tint?: Tint; variant?: "arch" | "orb" | "bands"; className?: string }) {
  const t = tints[tint];
  const style = { "--art-bg": t.bg, "--art-light": t.light, "--art-floor": t.floor, "--art-deep": t.deep } as CSSProperties;
  return (
    <div aria-hidden="true" className={cn("art relative h-full w-full overflow-hidden", `art-${variant}`, className)} style={style}>
      <span className="art-light" />
      <span className="art-floor" />
      <span className="stage-grain" />
    </div>
  );
}
