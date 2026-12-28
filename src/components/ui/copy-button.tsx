"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Copies a value and says so for two seconds. The visible word stays short; screen readers hear what was copied.
 * tone "dark" sits on burgundy cards (the picnic bank card).
 */
export function CopyButton({
  value,
  label,
  tone = "light",
  className,
}: {
  value: string;
  label: string;
  tone?: "light" | "dark";
  className?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard?.writeText(value).catch(() => {});
          setDone(true);
          navigator.vibrate?.(8);
          setTimeout(() => setDone(false), 2000);
        }}
        className={cn(
          "min-h-11 shrink-0 rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms]",
          tone === "light"
            ? "bg-white text-burgundy-700 shadow-panel hover:bg-pink-50"
            : "bg-white/12 text-white ring-1 ring-white/25 hover:bg-white/20",
          done && (tone === "light" ? "bg-pink-50" : "bg-white/25"),
          className,
        )}
      >
        <span aria-hidden="true">{done ? "Copied" : "Copy"}</span>
        <span className="sr-only">Copy {label}</span>
      </button>
      <span aria-live="polite" className="sr-only">
        {done ? `${label} copied` : ""}
      </span>
    </>
  );
}
