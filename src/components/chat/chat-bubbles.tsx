"use client";

import { useRef, useState } from "react";
import type { ChatMessage } from "@/domain/crm/chat-types";
import { formatBytes, formatDuration } from "@/lib/chat-file";
import { cn } from "@/lib/cn";

const TZ = "Africa/Lagos";
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const longFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

export const dayKey = (iso: string) => dayFmt.format(new Date(iso));
export const chatTime = (iso: string) => timeFmt.format(new Date(iso));

/** Today, Yesterday, or 18 Dec 2026, in Lagos time. */
export function dayLabel(iso: string, now = new Date()): string {
  const k = dayKey(iso);
  if (k === dayKey(now.toISOString())) return "Today";
  if (k === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return "Yesterday";
  return longFmt.format(new Date(iso));
}

export function DateSeparator({ iso }: { iso: string }) {
  const label = dayLabel(iso);
  return (
    <div className="my-3 flex justify-center" role="separator" aria-label={label} suppressHydrationWarning>
      <span suppressHydrationWarning className="rounded-pill bg-white/90 px-3 py-1 text-micro font-semibold text-grey-700 shadow-[0_1px_2px_rgb(17_17_19/0.06)]">{label}</span>
    </div>
  );
}

function Ticks({ read, state }: { read: boolean; state?: "sending" | "failed" }) {
  if (state === "sending") {
    return <svg aria-label="Sending" role="img" width="14" height="14" viewBox="0 0 16 16" className="shrink-0 opacity-70"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M8 4.8V8l2 1.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>;
  }
  if (state === "failed") return null;
  return (
    <svg aria-label={read ? "Read" : "Delivered"} role="img" width="18" height="12" viewBox="0 0 18 12" className={cn("shrink-0", read ? "text-pink-300" : "opacity-70")}>
      <path d="M1 6.5 4.2 9.6 10.6 2.4M7.4 9.6 13.8 2.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function VoicePlayer({ src, duration, mine }: { src: string; duration: number; mine: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => setPlaying(false));
    else a.pause();
  };
  return (
    <div className="flex w-[min(15rem,62vw)] items-center gap-3 py-1">
      <button type="button" onClick={toggle} aria-label={playing ? "Pause voice note" : "Play voice note"}
        className={cn("grid size-11 shrink-0 place-items-center rounded-full", mine ? "bg-white text-burgundy-700" : "bg-burgundy-700 text-white")}>
        {playing ? (
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><rect x="3.5" y="2.5" width="3" height="11" rx="1" /><rect x="9.5" y="2.5" width="3" height="11" rx="1" /></svg>
        ) : (
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7Z" /></svg>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className={cn("h-1.5 overflow-hidden rounded-pill", mine ? "bg-white/30" : "bg-grey-200")}>
          <div className={cn("h-full origin-left rounded-pill", mine ? "bg-white" : "bg-burgundy-700")} style={{ transform: `scaleX(${progress})` }} />
        </div>
        <p className={cn("mt-1.5 text-micro tabular-nums", mine ? "text-pink-100" : "text-grey-500")}>{formatDuration(playing || elapsed ? elapsed : duration)}</p>
      </div>
      <audio ref={audio} src={src} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setProgress(0); setElapsed(0); }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          const total = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : duration;
          setElapsed(a.currentTime);
          setProgress(total ? Math.min(1, a.currentTime / total) : 0);
        }} />
    </div>
  );
}

function DocumentCard({ m, href, mine }: { m: ChatMessage; href: string | null; mine: boolean }) {
  const ext = (m.fileName?.split(".").pop() ?? "file").toUpperCase();
  const inner = (
    <>
      <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center rounded-tile text-micro font-bold", mine ? "bg-white/15 text-white" : "bg-pink-50 text-burgundy-700")}>{ext}</span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{m.fileName ?? "Document"}</span>
        <span className={cn("block text-micro", mine ? "text-pink-100" : "text-grey-500")}>{m.fileBytes ? formatBytes(m.fileBytes) : ""}{href ? " · Tap to open" : ""}</span>
      </span>
    </>
  );
  const cls = cn("flex w-[min(17rem,66vw)] items-center gap-3 rounded-card p-2", mine ? "bg-white/10" : "bg-grey-100");
  return href ? <a href={href} target="_blank" rel="noopener" className={cls}>{inner}</a> : <div className={cls}>{inner}</div>;
}

export type BubbleProps = {
  m: ChatMessage;
  mine: boolean;
  side: "visitor" | "staff";
  grouped: boolean;
  readAt: string | null;
  state?: "sending" | "failed";
  localUrl?: string;
  onRetry?: () => void;
  onMediaLoad?: () => void;
};

export function Bubble({ m, mine, side, grouped, readAt, state, localUrl, onRetry, onMediaLoad }: BubbleProps) {
  if (m.sender === "system") {
    return <p className="mx-auto my-1 max-w-md rounded-card bg-pink-50 px-4 py-2.5 text-center text-small text-grey-700">{m.body}</p>;
  }
  const src = localUrl ?? (state ? null : `/api/chat/files/${m.id}`);
  const read = mine && !state && !!readAt && readAt >= m.createdAt;
  const who = m.sender === "staff" ? (m.author ?? "ThelmaSays") : null;
  const showName = !grouped && !mine && who;
  const showOwnName = side === "staff" && mine && !grouped && who;
  return (
    <div className={cn("flex max-w-[86%] flex-col sm:max-w-[72%]", mine ? "self-end items-end" : "self-start items-start")}>
      {(showName || showOwnName) && <span className="mb-1 px-2 text-micro font-semibold text-burgundy-700">{who}</span>}
      <div className={cn(
        "relative rounded-[1.125rem] px-3 py-2 text-[0.9375rem] leading-relaxed shadow-[0_1px_1.5px_rgb(17_17_19/0.08)]",
        mine ? "bg-burgundy-700 text-white" : "bg-white text-grey-950",
        !grouped && (mine ? "rounded-tr-md" : "rounded-tl-md"),
        state === "failed" && "opacity-80",
      )}>
        {m.kind === "image" && src && (
          <a href={src} target="_blank" rel="noopener" className="-mx-1.5 -mt-0.5 mb-1 block overflow-hidden rounded-[0.875rem]">
            {/* eslint-disable-next-line @next/next/no-img-element -- private file behind a signed redirect; next/image cannot cache it */}
            <img src={src} alt={m.body ? m.body : "Photo"} loading="lazy" onLoad={onMediaLoad} className="max-h-80 w-[min(17rem,66vw)] bg-grey-100 object-cover" />
          </a>
        )}
        {m.kind === "voice" && (src ? <VoicePlayer src={src} duration={m.duration ?? 0} mine={mine} /> : <p>Voice note</p>)}
        {m.kind === "document" && <DocumentCard m={m} href={src} mine={mine} />}
        {m.body && <p className="break-words whitespace-pre-wrap">{m.body}</p>}
        <span className={cn("float-right mt-1 ml-3 inline-flex translate-y-0.5 items-center gap-1 text-micro", mine ? "text-pink-100" : "text-grey-500")}>
          <time dateTime={m.createdAt}>{chatTime(m.createdAt)}</time>
          {mine && <Ticks read={read} state={state} />}
        </span>
      </div>
      {state === "failed" && (
        <button type="button" onClick={onRetry} className="mt-1 min-h-11 rounded-pill px-3 text-small font-semibold text-danger-700 hover:bg-danger-50">
          Not sent. Tap to try again.
        </button>
      )}
    </div>
  );
}
