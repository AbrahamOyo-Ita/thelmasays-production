import { cn } from "@/lib/cn";
import type { Tint } from "@/content/demo";

/**
 * Placeholder imagery: abstract brand-colour compositions. No photos of real people (Sprint 0 rule).
 * Purely decorative, so aria-hidden.
 */
const tints: Record<Tint, { bg: string; a: string; b: string; c: string }> = {
  pink: { bg: "var(--color-pink-100)", a: "var(--color-pink-300)", b: "var(--color-white)", c: "var(--color-burgundy-500)" },
  burgundy: { bg: "var(--color-burgundy-900)", a: "var(--color-burgundy-500)", b: "var(--color-pink-300)", c: "var(--color-burgundy-700)" },
  porcelain: { bg: "var(--color-porcelain)", a: "var(--color-pink-100)", b: "var(--color-grey-200)", c: "var(--color-burgundy-700)" },
  blush: { bg: "var(--color-pink-50)", a: "var(--color-pink-300)", b: "var(--color-pink-100)", c: "var(--color-burgundy-700)" },
  wine: { bg: "var(--color-burgundy-700)", a: "var(--color-burgundy-900)", b: "var(--color-pink-500)", c: "var(--color-pink-100)" },
  rose: { bg: "var(--color-pink-300)", a: "var(--color-pink-100)", b: "var(--color-burgundy-500)", c: "var(--color-white)" },
};

export function AbstractArt({ tint = "pink", variant = "arch", className }: { tint?: Tint; variant?: "arch" | "orb" | "bands"; className?: string }) {
  const t = tints[tint];
  return (
    <div aria-hidden="true" className={cn("relative h-full w-full overflow-hidden", className)} style={{ background: t.bg }}>
      <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        {variant === "arch" && (
          <>
            <path d="M80 520V250a120 120 0 0 1 240 0v270z" fill={t.a} />
            <path d="M130 520V270a70 70 0 0 1 140 0v250z" fill={t.b} opacity="0.75" />
            <circle cx="310" cy="110" r="34" fill={t.c} opacity="0.85" />
          </>
        )}
        {variant === "orb" && (
          <>
            <circle cx="200" cy="230" r="170" fill={t.a} />
            <circle cx="250" cy="300" r="110" fill={t.b} opacity="0.7" />
            <rect x="40" y="430" width="320" height="2" fill={t.c} />
          </>
        )}
        {variant === "bands" && (
          <>
            <rect x="-20" y="80" width="440" height="90" rx="45" fill={t.a} transform="rotate(-12 200 125)" />
            <rect x="-20" y="230" width="440" height="90" rx="45" fill={t.b} opacity="0.8" transform="rotate(-12 200 275)" />
            <rect x="-20" y="380" width="440" height="90" rx="45" fill={t.c} opacity="0.5" transform="rotate(-12 200 425)" />
          </>
        )}
      </svg>
    </div>
  );
}
