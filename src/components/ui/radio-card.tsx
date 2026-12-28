import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

/** A choice shown as a card. Its own module so a form that needs only cards does not ship every field (D-075). */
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
