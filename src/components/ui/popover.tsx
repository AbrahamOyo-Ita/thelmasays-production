"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Floating panel for the custom select and date pickers. It uses the browser's popover top layer, so it is
 * never clipped by a scrolling dialog and sits above modal dialogs. It opens below the trigger and flips
 * above it when there is no room. Closes on outside press. Escape is handled by each control so focus can
 * return to the trigger.
 */
export function Popover({
  anchorRef,
  open,
  onClose,
  children,
  className,
  align = "start",
  matchWidth = false,
  ...rest
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  align?: "start" | "end";
  matchWidth?: boolean;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width?: number; placement: "top" | "bottom" } | null>(null);

  const place = useCallback(() => {
    const a = anchorRef.current?.getBoundingClientRect();
    const el = ref.current;
    if (!a || !el) return;
    const gap = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = matchWidth ? Math.max(a.width, 200) : el.offsetWidth;
    const height = el.offsetHeight;
    const roomBelow = vh - a.bottom - gap - 8;
    const roomAbove = a.top - gap - 8;
    const placement = height > roomBelow && roomAbove > roomBelow ? "top" : "bottom";
    const top = placement === "bottom" ? a.bottom + gap : Math.max(8, a.top - gap - height);
    const left = Math.max(8, Math.min(align === "end" ? a.right - width : a.left, vw - width - 8));
    setPos({ top, left, width: matchWidth ? width : undefined, placement });
  }, [anchorRef, align, matchWidth]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const shown = el.matches(":popover-open");
    if (open && !shown) {
      el.showPopover();
      place();
    } else if (!open && shown) {
      el.hidePopover();
      setPos(null);
    }
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    const onMove = () => place();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (el?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
    };
    const ro = new ResizeObserver(onMove);
    if (el) ro.observe(el);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [open, place, onClose, anchorRef]);

  return (
    <div
      ref={ref}
      popover="manual"
      {...rest}
      style={{ inset: "auto", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width, margin: 0 }}
      className={cn(
        "fixed overflow-visible border-0 bg-transparent p-0 text-ui text-grey-950",
        "transition-opacity duration-[200ms] ease-out starting:open:opacity-0",
        className,
      )}
    >
      <div className={cn("rounded-card border border-grey-200 bg-white shadow-[0_12px_40px_-12px_rgb(17_17_19/0.28)]", pos?.placement === "top" ? "origin-bottom" : "origin-top")}>{children}</div>
    </div>
  );
}

/** Trigger look shared by the custom select and date pickers, matching text inputs. */
export const triggerClass =
  "flex w-full min-h-12 items-center gap-3 rounded-input bg-grey-100 px-4 text-left text-ui text-grey-950 shadow-[inset_0_0_0_1px_transparent] transition-[box-shadow,background-color] duration-[200ms] hover:bg-grey-200/60 focus-visible:bg-white focus-visible:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] focus-visible:outline-2 aria-expanded:bg-white aria-expanded:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] aria-[invalid=true]:bg-danger-50 aria-[invalid=true]:shadow-[inset_0_0_0_1px_var(--color-danger-700)] disabled:cursor-not-allowed disabled:opacity-60";

export function Chevron({ open, className }: { open?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className={cn("shrink-0 text-grey-700 transition-transform duration-[200ms] ease-out", open && "rotate-180", className)}>
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
