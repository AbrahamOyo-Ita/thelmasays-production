import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "destructive" | "inverse";
type Size = "md" | "lg";

const base =
  "group relative inline-flex select-none items-center justify-center gap-2.5 whitespace-nowrap rounded-pill font-sans font-semibold tracking-[-0.005em] transition-[background-color,color,box-shadow,transform] duration-[200ms] ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-burgundy-700 text-white hover:bg-burgundy-900",
  secondary: "bg-white text-burgundy-700 shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] hover:bg-pink-50",
  ghost: "text-burgundy-700 hover:bg-pink-50",
  destructive: "bg-danger-700 text-white hover:brightness-90",
  inverse: "bg-white text-burgundy-900 hover:bg-pink-100",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-5 text-[0.9375rem]",
  lg: "min-h-14 px-7 text-base",
};
/** With an arrow badge the pill hugs the badge on the right (D-066). */
const badgeSizes: Record<Size, string> = { md: "pr-1 pl-5", lg: "pr-1.5 pl-7" };

/** The round arrow badge: pink on burgundy, burgundy on light, so it always reads as the button's own accent. */
const badgeTone: Record<Variant, string> = {
  primary: "bg-pink-300 text-burgundy-900",
  secondary: "bg-burgundy-700 text-white",
  ghost: "bg-pink-100 text-burgundy-700",
  destructive: "bg-white/20 text-white",
  inverse: "bg-burgundy-900 text-white",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string, arrow = false) {
  return cn(base, variants[variant], sizes[size], arrow && badgeSizes[size], className);
}

/** Use inside a plain <a> or <Link> styled with buttonClass(..., true) to get the same badge. */
export function Arrow({ variant = "primary", size = "md" }: { variant?: Variant; size?: Size }) {
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-full", size === "lg" ? "size-11" : "size-9", badgeTone[variant])}>
      <svg width="16" height="16" viewBox="0 0 16 16" className="-rotate-45 transition-transform duration-[200ms] ease-out group-hover:rotate-0">
        <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Spinner() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className="animate-spin">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

type Common = { variant?: Variant; size?: Size; arrow?: boolean; children: ReactNode; className?: string };

export function ButtonLink({ href, variant, size, arrow, children, className, ...rest }: Common & ComponentProps<typeof Link>) {
  return (
    // data-cta: every button-style link is a CTA for analytics (cta_clicked, PRD section 22).
    <Link href={href} data-cta="" className={buttonClass(variant, size, className, arrow)} {...rest}>
      <span>{children}</span>
      {arrow && <Arrow variant={variant} size={size} />}
    </Link>
  );
}

/** Loading keeps the label in place (width never jumps) and overlays a spinner. */
export function Button({
  variant,
  size,
  arrow,
  loading,
  loadingLabel = "Working",
  children,
  className,
  disabled,
  ...rest
}: Common & ComponentProps<"button"> & { loading?: boolean; loadingLabel?: string }) {
  return (
    <button className={buttonClass(variant, size, className, arrow)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <span className={cn("inline-flex items-center gap-2.5", loading && "invisible")}>
        <span>{children}</span>
        {arrow && <Arrow variant={variant} size={size} />}
      </span>
      {loading && (
        <span className="absolute inset-0 inline-flex items-center justify-center gap-2">
          <Spinner />
          <span className="sr-only">{loadingLabel}</span>
        </span>
      )}
    </button>
  );
}
