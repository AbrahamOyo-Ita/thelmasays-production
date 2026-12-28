import { cn } from "@/lib/cn";

/** Required next to any demo number, price, testimonial or record. Principle 8: nothing invented. */
export function DemoLabel({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-micro font-medium",
        tone === "light" ? "bg-grey-100 text-grey-700" : "bg-white/10 text-pink-100",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", tone === "light" ? "bg-pink-500" : "bg-pink-300")} />
      Demo content
    </span>
  );
}

/**
 * Section label (D-068): a pill tag that says plainly what the section is for, large enough to read at a glance.
 * `index` is kept for call sites but not shown: sections are not a sequence, so numbering them would be decoration.
 */
export function SectionLabel({ children, className, tone = "light" }: { index?: string; children: React.ReactNode; className?: string; tone?: "light" | "dark" }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2.5 rounded-pill py-2 pr-4 pl-3 text-[0.9375rem] leading-none font-medium",
        tone === "light" ? "bg-pink-50 text-burgundy-700 ring-1 ring-pink-100" : "bg-white/10 text-pink-100 ring-1 ring-white/15",
        className,
      )}
      data-reveal="fade"
    >
      <span aria-hidden="true" className={cn("size-2 rotate-45 rounded-[1.5px]", tone === "light" ? "bg-pink-500" : "bg-pink-300")} />
      <span>{children}</span>
    </p>
  );
}

export type Status = "success" | "warning" | "danger" | "info" | "neutral";
const statusStyles: Record<Status, string> = {
  success: "bg-success-50 text-success-700",
  warning: "bg-warning-50 text-warning-700",
  danger: "bg-danger-50 text-danger-700",
  info: "bg-info-50 text-info-700",
  neutral: "bg-neutral-50 text-neutral-700",
};
const dotStyles: Record<Status, string> = {
  success: "bg-success-700",
  warning: "bg-warning-700",
  danger: "bg-danger-700",
  info: "bg-info-700",
  neutral: "bg-neutral-700",
};

/** Status is always dot plus label, never colour alone. */
export function StatusBadge({ status, children, className }: { status: Status; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-micro font-semibold whitespace-nowrap", statusStyles[status], className)}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", dotStyles[status])} />
      {children}
    </span>
  );
}

export function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-pill bg-pink-100 px-3 py-1 text-small font-medium text-burgundy-700", className)}>{children}</span>;
}
