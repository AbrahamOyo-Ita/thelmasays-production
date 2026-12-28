"use client";

import Image from "next/image";
import { useRef, useState } from "react";

/**
 * A branded poster for a YouTube video. Nothing loads from YouTube until the visitor presses play:
 * no third-party script on first load (Lighthouse), no tracking before consent, and no black box while it loads.
 */
export function VideoFacade({ videoId, title, poster, label }: { videoId: string; title: string; poster: string; label: string }) {
  const [playing, setPlaying] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  if (playing) {
    return (
      <iframe
        ref={frameRef}
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        className="h-full w-full border-0"
        onLoad={() => frameRef.current?.focus()}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      className="video-facade group relative block h-full w-full cursor-pointer overflow-hidden text-left"
    >
      {/* The accessible name includes the visible words (WCAG 2.5.3), then says what plays. */}
      <Image src={poster} alt="" fill sizes="(min-width: 1280px) 1280px, 100vw" className="video-facade-img object-cover" />
      {/* Burgundy wash for legibility, strongest bottom left where the caption sits */}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-tr from-burgundy-900/85 via-burgundy-900/25 to-transparent" />
      <span className="absolute bottom-5 left-5 flex items-center gap-4 md:bottom-10 md:left-10 md:gap-6">
        <span aria-hidden="true" className="video-play relative grid size-16 shrink-0 place-items-center rounded-full bg-white text-burgundy-700 shadow-overlay md:size-24">
          <span className="video-play-ring absolute inset-0 rounded-full border-2 border-white/70" />
          <svg viewBox="0 0 24 24" className="ml-1 size-6 md:size-8" fill="currentColor">
            <path d="M8 5.5v13a1 1 0 0 0 1.52.85l10.5-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5Z" />
          </svg>
        </span>
        <span className="flex flex-col items-start gap-2">
          <span className="rounded-pill bg-white/15 px-3 py-1.5 text-micro font-semibold tracking-[0.12em] text-white backdrop-blur">
            {label}
          </span>
          <span className="hidden text-small text-pink-100 sm:inline">Press play to load the video</span>
          <span className="sr-only">. Play video: {title}</span>
        </span>
      </span>
    </button>
  );
}
