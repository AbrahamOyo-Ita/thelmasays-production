"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { inputClass } from "./field";

/** Whole-number field with − and + buttons. Arrow keys step, Page keys step by ten. No native spinner. */
export function NumberStepper({
  id,
  value,
  onChange,
  min = 0,
  max = 9999,
  step = 1,
  unit,
  ...aria
}: { id?: string; value: number | ""; onChange: (n: number) => void; min?: number; max?: number; step?: number; unit?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.trunc(n)));
  const current = value === "" ? min : value;
  const set = (n: number) => {
    setText(null);
    onChange(clamp(n));
  };
  const btn = "flex size-12 shrink-0 items-center justify-center text-burgundy-700 transition-colors duration-[200ms] hover:bg-pink-50 disabled:text-grey-300 disabled:hover:bg-transparent";
  return (
    <div className="flex w-fit items-stretch overflow-hidden rounded-input bg-grey-100 has-[input:focus]:bg-white has-[input:focus]:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)]">
      <button type="button" className={btn} aria-label="Decrease" disabled={current <= min} onClick={() => set(current - step)} tabIndex={-1}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
          <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      <label className="flex items-center">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          role="spinbutton"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={current}
          aria-invalid={aria["aria-invalid"] || undefined}
          aria-describedby={aria["aria-describedby"]}
          value={text ?? String(value)}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, "");
            setText(raw);
            if (raw !== "") onChange(clamp(Number(raw)));
          }}
          onBlur={() => setText(null)}
          onKeyDown={(e) => {
            const d = { ArrowUp: step, ArrowDown: -step, PageUp: step * 10, PageDown: -step * 10 }[e.key];
            if (d) {
              e.preventDefault();
              set(current + d);
            } else if (e.key === "Home") {
              e.preventDefault();
              set(min);
            } else if (e.key === "End") {
              e.preventDefault();
              set(max);
            }
          }}
          className="tabular h-12 w-16 bg-transparent text-center text-ui font-semibold text-grey-950 outline-none"
        />
        {unit && <span className="pr-2 text-small text-grey-500">{unit}</span>}
      </label>
      <button type="button" className={btn} aria-label="Increase" disabled={current >= max} onClick={() => set(current + step)} tabIndex={-1}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
          <path d="M3.5 8h9M8 3.5v9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/** Custom checkbox. A real checkbox stays underneath for forms, keyboards and screen readers. */
export function Checkbox({
  id,
  checked,
  onChange,
  children,
  className,
  ...aria
}: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; className?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  return (
    <label htmlFor={id} className={cn("group flex cursor-pointer items-start gap-3", className)}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-invalid={aria["aria-invalid"] || undefined}
        aria-describedby={aria["aria-describedby"]}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-[5px] border-[1.5px] transition-[background-color,border-color] duration-[200ms]",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-burgundy-700",
          checked ? "border-burgundy-700 bg-burgundy-700 text-white" : "border-grey-500 bg-white group-hover:border-burgundy-700",
          aria["aria-invalid"] && !checked && "border-danger-700",
        )}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" className={cn("transition-[opacity,transform] duration-[200ms]", checked ? "scale-100 opacity-100" : "scale-50 opacity-0")}>
          <path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

/** Search field with an icon and a clear button. Works controlled, or uncontrolled inside a GET form. */
export function SearchInput({
  id,
  value,
  defaultValue,
  onChange,
  placeholder = "Search",
  name,
  className,
  label,
  submitOnClear = false,
}: { id: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; placeholder?: string; name?: string; className?: string; label: string; submitOnClear?: boolean }) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const ref = useRef<HTMLInputElement>(null);
  const set = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
  };
  return (
    <div className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-grey-500">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
      </svg>
      <input
        ref={ref}
        id={id}
        name={name}
        type="search"
        autoComplete="off"
        value={current}
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
        className={cn(inputClass, "pr-11 pl-11 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none")}
      />
      {current && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            set("");
            ref.current?.focus();
            if (submitOnClear) window.setTimeout(() => ref.current?.form?.requestSubmit(), 0);
          }}
          className="absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-grey-500 transition-colors duration-[200ms] hover:bg-grey-200 hover:text-grey-950"
        >
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
}
