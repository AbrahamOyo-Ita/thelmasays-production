"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";

type Day = { label: string; kobo: string };

/**
 * The banking-app moment: today's verified money, the week and what is still owed, with a 7-day trend.
 * One series, so no legend. Hover or focus a day for its figure; a hidden table carries the same data.
 */
export function CollectionsCard({ todayKobo, weekKobo, outstandingKobo, deltaPct, days }: { todayKobo: string; weekKobo: string; outstandingKobo: string; deltaPct: number; days: Day[] }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const values = days.map((d) => Number(BigInt(d.kobo) / 100n));
  const W = 320;
  const H = 96;
  const pad = 6;
  const max = Math.max(...values) * 1.12;
  const x = (i: number) => pad + (i * (W - pad * 2)) / (values.length - 1);
  const y = (v: number) => H - 4 - (v / max) * (H - 16);
  // Smooth curve through the points (Catmull-Rom to Bezier).
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  const line = pts
    .map(([px, py], i) => {
      if (i === 0) return `M${px},${py}`;
      const [x0, y0] = pts[i - 2] ?? pts[i - 1]!;
      const [x1, y1] = pts[i - 1]!;
      const [x3, y3] = pts[i + 1] ?? [px, py];
      return `C${x1 + (px - x0) / 6},${y1 + (py - y0) / 6} ${px - (x3 - x1) / 6},${py - (y3 - y1) / 6} ${px},${py}`;
    })
    .join(" ");
  const area = `${line} L${x(values.length - 1)},${H} L${x(0)},${H} Z`;
  const active = hover ?? values.length - 1;

  return (
    <section aria-labelledby={`${id}-title`} className="on-dark admin-panel relative isolate overflow-hidden rounded-[20px] p-6 text-white shadow-[var(--shadow-glow)] md:p-7">
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <h2 id={`${id}-title`} className="text-small text-pink-100">
            Verified today
          </h2>
          <p className="tabular mt-2 text-[2.75rem] leading-none font-semibold tracking-[-0.03em] md:text-[3.25rem]">{formatNaira(BigInt(todayKobo))}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill bg-white/10 px-2.5 py-1 text-micro font-semibold text-pink-100">
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
              <path d="M2.5 8.5 6 4.5l3.5 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Up {deltaPct}% on this day last week
          </p>
        </div>
        <Link href="/admin/finance" className="relative rounded-pill px-3 py-2 text-small font-semibold text-pink-100 transition-colors duration-[200ms] hover:bg-white/10 hover:text-white">
          Finance
        </Link>
      </div>

      <div className="relative mt-6">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-24 w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-pink-300)" stopOpacity="0.35" />
              <stop offset="1" stopColor="var(--color-pink-300)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${id}-fill)`} />
          <path d={line} fill="none" stroke="var(--color-pink-300)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          <line x1={x(active)} x2={x(active)} y1={0} y2={H} stroke="var(--color-white)" strokeOpacity="0.18" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </svg>
        {/* Marker drawn in HTML so it stays round when the chart stretches. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-pink-300 ring-4 ring-burgundy-900"
          style={{ left: `${(x(active) / W) * 100}%`, top: `${(y(values[active]!) / H) * 100}%` }}
        />
        <div
          role="presentation"
          className="pointer-events-none absolute -top-9 -translate-x-1/2 rounded-input bg-white px-2.5 py-1 text-micro font-semibold whitespace-nowrap text-grey-950 shadow-[var(--shadow-overlay)] transition-opacity duration-[200ms]"
          style={{ left: `${Math.min(88, Math.max(12, (x(active) / W) * 100))}%`, opacity: hover === null ? 0 : 1 }}
        >
          {hover !== null && (
            <>
              {days[hover]!.label}: <span className="tabular">{formatNaira(BigInt(days[hover]!.kobo))}</span>
            </>
          )}
        </div>
        {/* Hit targets wider than the marks, one per day. */}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} onPointerLeave={() => setHover(null)}>
          {days.map((d, i) => (
            <button
              key={d.label}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              className="h-full cursor-crosshair"
            />
          ))}
        </div>
      </div>
      <div className="mt-2 grid text-center text-micro text-pink-100" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.label} className={cn(i === active && "font-semibold text-white")}>
            {d.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Verified each day, last 7 days</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{formatNaira(BigInt(d.kobo))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="relative mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5">
        <div>
          <dt className="text-micro text-pink-100">This week</dt>
          <dd className="tabular mt-1 text-[1.25rem] font-semibold">{formatNaira(BigInt(weekKobo))}</dd>
        </div>
        <div>
          <dt className="text-micro text-pink-100">Still owed to you</dt>
          <dd className="tabular mt-1 text-[1.25rem] font-semibold">{formatNaira(BigInt(outstandingKobo))}</dd>
        </div>
      </dl>
    </section>
  );
}
