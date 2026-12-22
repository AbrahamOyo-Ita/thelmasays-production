"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { embedSrc, providerLabel } from "@/domain/cms/video-url";
import type { ResolvedVideo } from "@/domain/cms/media-types";

/**
 * WEB-015: lightweight video. Shows a poster and a play button; the provider's player (or the uploaded file)
 * loads only after the visitor presses play, so a page with videos stays fast. Never autoplays on its own.
 */
export function VideoPlayer({ video, title, className, fill = false }: { video: ResolvedVideo; title?: string; className?: string; fill?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const name = title || video.title;
  const aspect = fill ? "h-full" : video.orientation === "portrait" ? "aspect-[9/16]" : video.orientation === "square" ? "aspect-square" : "aspect-video";
  const frame = cn(
    "relative w-full overflow-hidden bg-burgundy-900",
    aspect,
    !fill && video.orientation === "portrait" && "mx-auto max-w-[min(100%,22rem)]",
    className,
  );

  if (playing) {
    if (video.source === "upload" && video.src) {
      return (
        <div className={frame}>
          <video className="absolute inset-0 h-full w-full bg-black object-contain" src={video.src} poster={video.poster ?? undefined} controls autoPlay playsInline preload="none" aria-label={name}>
            <track kind="captions" />
          </video>
        </div>
      );
    }
    if (video.source !== "upload" && video.externalId && video.url) {
      return (
        <div className={frame}>
          <iframe
            className="absolute inset-0 h-full w-full border-0"
            src={embedSrc(video.source, video.externalId, video.url)}
            title={name}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      );
    }
  }

  return (
    <div className={frame}>
      <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 flex h-full w-full cursor-pointer items-center justify-center text-left">
        {video.poster ? (
          // Provider thumbnails are remote and change per video; a plain lazy img avoids an optimiser round trip.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={video.poster} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[800ms] ease-out group-hover:scale-[1.03]" />
        ) : (
          <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,var(--color-burgundy-500),var(--color-burgundy-900)_70%)]" />
        )}
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <span className="relative flex size-18 items-center justify-center rounded-full bg-white/95 text-burgundy-700 shadow-lg transition-transform duration-[200ms] ease-out group-hover:scale-105 group-focus-visible:scale-105">
          <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" className="translate-x-0.5">
            <path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" />
          </svg>
        </span>
        <span className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-3 text-white">
          <span className="line-clamp-2 font-display text-[1.125rem] leading-snug [text-shadow:0_1px_12px_rgb(0_0_0/0.4)]">{name}</span>
          <span className="shrink-0 rounded-pill bg-black/45 px-2.5 py-1 text-micro font-semibold backdrop-blur">{providerLabel(video.source)}</span>
        </span>
        <span className="sr-only">Play video: {name}</span>
      </button>
    </div>
  );
}
