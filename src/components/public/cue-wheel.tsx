"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

export type WheelIcon = "mentor" | "lead" | "member" | "workshop" | "picnic" | "stage";
export type WheelItem = { title: string; icon: WheelIcon };

const icons: Record<WheelIcon, React.ReactNode> = {
  mentor: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.5M17.5 14.5A5 5 0 0 1 20.5 19" />
    </>
  ),
  lead: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />,
  member: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />,
  workshop: <path d="M4 20l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L8 19l-4 1ZM13.5 7.5l3 3" />,
  picnic: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </>
  ),
  stage: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
};

/** Tile colours cycle through the brand pairs, so neighbours never match. */
const tiles = [
  "bg-burgundy-700 text-white",
  "bg-pink-100 text-burgundy-700",
  "bg-pink-300 text-burgundy-900",
  "bg-burgundy-900 text-pink-100",
  "bg-pink-500 text-white",
];

/** One card passes the middle every STEP_MS. */
const STEP_MS = 2600;
/** How much the roll slows as a card passes the middle (0 = steady speed, 1 = a full stop). It never fully stops. */
const LINGER = 0.8;
const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const SLOTS = 2; // cards shown above and below the one in focus

/** Wheel position after `ms` of rolling: always moving, slowest as each card sits in the middle. */
function positionAt(ms: number) {
  const x = ms / STEP_MS;
  return x - (LINGER * Math.sin(2 * Math.PI * x)) / (2 * Math.PI);
}

/** Paint every card for a wheel position. Signed distance d from the middle, the short way round the ring. */
function paint(cards: (HTMLDivElement | null)[], pos: number) {
  const n = cards.length;
  cards.forEach((el, i) => {
    if (!el) return;
    let d = (((i - pos) % n) + n) % n;
    if (d > n / 2) d -= n;
    const a = Math.abs(d);
    el.style.setProperty("--d", d.toFixed(4));
    el.style.setProperty("--a", Math.min(a, SLOTS + 1).toFixed(4));
    el.style.setProperty("--f", Math.max(0, 1 - a).toFixed(4));
    el.style.zIndex = String(10 - Math.round(a));
    el.classList.toggle("is-focus", a < 0.5);
  });
}

/**
 * D-069: what HerHaven offers as an iOS-style picker that rolls forever. The card in the middle is white and sharp;
 * its neighbours shrink, fade and pass under a soft blur. Driven by requestAnimationFrame with no React render per
 * frame; transform and opacity only. Pauses on keyboard focus, off screen, a hidden tab or the pause button
 * (WCAG 2.2.2), and stands still under reduced motion. Screen readers get the plain list instead.
 */
export function CueWheel({ items, title }: { items: WheelItem[]; title?: string }) {
  // Short lists run round twice, so the wrap point sits far outside the visible window and the loop looks endless.
  const ring = items.length < SLOTS * 2 + 4 ? [...items, ...items] : items;
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
  const [visible, setVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<(HTMLDivElement | null)[]>([]);
  const elapsedRef = useRef(0); // rolled time, kept across pauses so play resumes where it stopped

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)));
    if (rootRef.current) io.observe(rootRef.current);
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const running = !reduced && !paused && !held && visible;
  useEffect(() => {
    const cards = cardsRef.current.slice(0, ring.length);
    paint(cards, positionAt(elapsedRef.current));
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // Cap the frame gap so a stalled frame never makes the wheel jump.
      elapsedRef.current += Math.min(now - last, 64);
      last = now;
      paint(cards, positionAt(elapsedRef.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, ring.length]);

  return (
    <div ref={rootRef} className="cue-wheel-wrap relative mx-auto w-full max-w-[25rem] lg:mr-0">
      <ul className="sr-only" aria-label={title}>
        {items.map((it) => (
          <li key={it.title}>{it.title}</li>
        ))}
      </ul>

      <div aria-hidden="true" className="cue-wheel">
        {ring.map((it, i) => {
          // First paint (and the server render) matches what paint() draws at position 0.
          const d0 = i > ring.length / 2 ? i - ring.length : i;
          const a0 = Math.abs(d0);
          return (
            <div
              key={`${it.title}-${i}`}
              ref={(el) => {
                cardsRef.current[i] = el;
              }}
              className="cue-wheel-item"
              style={{
                ["--d" as string]: d0,
                ["--a" as string]: Math.min(a0, SLOTS + 1),
                ["--f" as string]: a0 === 0 ? 1 : 0,
                zIndex: 10 - a0,
              }}
            >
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-[0.8rem]",
                  tiles[(i % items.length) % tiles.length],
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {icons[it.icon]}
                </svg>
              </span>
              {/* Drawn as generated content: the faded copies are decoration, the sr-only list carries the words. */}
              <span className="cue-wheel-label" data-label={it.title} />
            </div>
          );
        })}
        <span className="cue-wheel-blur cue-wheel-blur-top" />
        <span className="cue-wheel-blur cue-wheel-blur-bottom" />
      </div>

      {!reduced && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          aria-pressed={paused}
          className="mt-1 mr-4 ml-auto grid size-11 place-items-center rounded-full bg-white/10 text-pink-100 ring-1 ring-white/20 transition-colors duration-[200ms] hover:bg-white/20 hover:text-white"
        >
          <span className="sr-only">{paused ? "Play the list" : "Pause the list"}</span>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor">
            {paused ? <path d="M8 5.5v13l11-6.5-11-6.5Z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
          </svg>
        </button>
      )}
    </div>
  );
}
