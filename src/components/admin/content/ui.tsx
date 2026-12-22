"use client";

import Image from "next/image";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import type { ResolvedMedia } from "@/domain/cms/media-types";

/** Native modal dialog: focus trap, Escape and backdrop for free. Calm 200 ms fade (admin motion rule). */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-6xl" };
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      className={cn(
        "m-auto max-h-[min(92svh,56rem)] w-[calc(100%-1.5rem)] overflow-hidden rounded-card bg-white p-0 text-ui text-grey-950 shadow-2xl backdrop:bg-grey-950/40 open:flex open:flex-col",
        "transition-opacity duration-[200ms] starting:open:opacity-0",
        widths[size],
      )}
    >
      {open && (
        <>
          <header className="flex items-start justify-between gap-4 border-b border-grey-200 px-5 py-4 md:px-6">
            <div>
              <h2 id={titleId} className="font-display text-[1.375rem] leading-tight">
                {title}
              </h2>
              {description && <p className="mt-1 text-small text-grey-500">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-input text-grey-700 hover:bg-grey-100" aria-label="Close">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-6">{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-grey-200 px-5 py-4 md:px-6">{footer}</footer>}
        </>
      )}
    </dialog>
  );
}

const providerStyle: Record<string, string> = {
  youtube: "bg-danger-50 text-danger-700",
  tiktok: "bg-grey-100 text-grey-950",
  facebook: "bg-info-50 text-info-700",
  upload: "bg-pink-100 text-burgundy-700",
  image: "bg-success-50 text-success-700",
};

export function ProviderBadge({ kind, source, className }: { kind: "image" | "video"; source: string; className?: string }) {
  const label = kind === "image" ? "Image" : ({ youtube: "YouTube", tiktok: "TikTok", facebook: "Facebook", upload: "Video file" } as Record<string, string>)[source] ?? "Video";
  return <span className={cn("inline-flex items-center rounded-pill px-2 py-0.5 text-micro font-semibold", providerStyle[kind === "image" ? "image" : source], className)}>{label}</span>;
}

/** Thumbnail for a library item or built-in asset. Images are resized by next/image. */
export function MediaThumb({ media, className, sizes = "240px" }: { media: ResolvedMedia | null; className?: string; sizes?: string }) {
  return (
    <div className={cn("relative overflow-hidden bg-grey-100", className)}>
      {media?.kind === "image" ? (
        <Image src={media.src} alt="" fill sizes={sizes} className="object-cover" style={media.focus ? { objectPosition: media.focus } : undefined} />
      ) : media?.kind === "video" && media.poster ? (
        // Provider thumbnails are remote; a plain lazy img keeps the optimiser out of it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : media?.kind === "video" ? (
        <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,var(--color-burgundy-500),var(--color-burgundy-900)_70%)]" />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-grey-500">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="9" cy="10" r="2" />
            <path d="m21 17-5-5-9 8" />
          </svg>
        </span>
      )}
      {media?.kind === "video" && (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-white/90 text-burgundy-700 shadow">
            <svg width="16" height="16" viewBox="0 0 24 24" className="translate-x-px">
              <path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" />
            </svg>
          </span>
        </span>
      )}
    </div>
  );
}

export function Switch({ id, checked, onChange, label, help }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-small font-semibold text-grey-950">
          {label}
        </label>
        {help && <p className="mt-0.5 text-small text-grey-500">{help}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-pill transition-colors duration-[200ms]", checked ? "bg-burgundy-700" : "bg-grey-300")}
      >
        <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform duration-[200ms]", checked ? "translate-x-6" : "translate-x-1")} />
      </button>
    </div>
  );
}

export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "warning" | "danger" | "success"; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  const tones = { info: "bg-info-50 text-info-700", warning: "bg-warning-50 text-warning-700", danger: "bg-danger-50 text-danger-700", success: "bg-success-50 text-success-700" };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex flex-wrap items-start justify-between gap-3 rounded-card px-4 py-3", tones[tone])}>
      <div className="min-w-0">
        <p className="text-small font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-small">{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Counter({ value, max }: { value: number; max: number }) {
  return <span className={cn("tabular text-micro", value > max ? "text-danger-700" : value > max * 0.9 ? "text-warning-700" : "text-grey-500")}>{value}/{max}</span>;
}
