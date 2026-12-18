import Link from "next/link";
import { cn } from "@/lib/cn";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "destructive" | "inverse";
type Size = "md" | "lg";

const base =
  "group relative inline-flex select-none items-center justify-center gap-2.5 whitespace-nowrap rounded-input font-sans font-semibold tracking-[-0.005em] transition-[background-color,color,box-shadow,transform] duration-[200ms] ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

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

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

function Arrow() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="transition-transform duration-[200ms] ease-out group-hover:translate-x-0.5">
      <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      <span>{children}</span>
      {arrow && <Arrow />}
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
    <button className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <span className={cn("inline-flex items-center gap-2.5", loading && "invisible")}>
        <span>{children}</span>
        {arrow && <Arrow />}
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
