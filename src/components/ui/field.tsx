import { cn } from "@/lib/cn";
import type { ComponentProps, ReactNode } from "react";

/** Label above, hint below, error replaces hint (PRD §20). */
export function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-small font-semibold text-grey-950">
        {label}
        {optional && <span className="ml-1.5 font-normal text-grey-500">(optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-small text-danger-700">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="mt-0.5 shrink-0">
            <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8 4.5v4M8 11h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-small text-grey-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "w-full min-h-12 rounded-input bg-grey-100 px-4 text-ui text-grey-950 placeholder:text-grey-500 shadow-[inset_0_0_0_1px_transparent] transition-[box-shadow,background-color] duration-[200ms] hover:bg-grey-200/60 focus:bg-white focus:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] focus-visible:outline-2 aria-[invalid=true]:bg-danger-50 aria-[invalid=true]:shadow-[inset_0_0_0_1px_var(--color-danger-700)] disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "min-h-28 py-3 leading-relaxed", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(inputClass, "appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-grey-700">
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Large tappable radio card for service and time-window choices. */
export function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  meta,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (v: string) => void;
  title: string;
  description?: string;
  meta?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer flex-col gap-1.5 rounded-card border bg-white p-5 transition-[border-color,background-color,box-shadow] duration-[200ms] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-burgundy-700",
        checked ? "border-burgundy-700 bg-pink-50 shadow-[inset_0_0_0_1px_var(--color-burgundy-700)]" : "border-grey-200 hover:border-grey-300 hover:bg-porcelain",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="sr-only" />
      <span className="flex items-start justify-between gap-4">
        <span className="text-base font-semibold text-grey-950">{title}</span>
        <span
          aria-hidden="true"
          className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition-colors", checked ? "border-burgundy-700 bg-burgundy-700" : "border-grey-300 bg-white")}
        >
          {checked && <span className="size-2 rounded-full bg-white" />}
        </span>
      </span>
      {description && <span className="text-small text-grey-700">{description}</span>}
      {meta && <span className="text-small text-grey-500">{meta}</span>}
    </label>
  );
}
