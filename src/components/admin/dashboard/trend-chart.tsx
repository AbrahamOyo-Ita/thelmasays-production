"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

type Series = { key: string; label: string; kind: "naira" | "count"; values: string[] };

const fmt = (kind: Series["kind"], v: number) => (kind === "naira" ? formatNaira(BigInt(Math.round(v)) * 100n) : v.toLocaleString("en-NG"));
const short = (kind: Series["kind"], v: number) =>
  kind === "naira" ? (v >= 1_000_000 ? `₦${+(v / 1_000_000).toFixed(1)}m` : v >= 1000 ? `₦${Math.round(v / 1000)}k` : `₦${v}`) : String(v);

/** Top of the axis: four equal steps of a round number, so every tick label is clean. */
function niceMax(max: number) {
  const raw = Math.max(max, 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return step * 4;
}

/**
 * D-032 bar chart: soft bars, one vivid highlight with a dark value tooltip.
 * Pointer hover or arrow keys move the highlight; a screen-reader table carries every value.
 */
export function TrendChart({ months, series, initialIndex }: { months: string[]; series: Series[]; initialIndex: number }) {
  const [key, setKey] = useState(series[0]!.key);
  const [idx, setIdx] = useState(initialIndex);
  const s = series.find((x) => x.key === key)!;
  // Money arrives as kobo strings (BigInt-safe); the chart scales in whole naira.
  const vals = s.values.map((v) => (s.kind === "naira" ? Number(BigInt(v) / 100n) : Number(v)));
  const total = vals.reduce((a, b) => a + b, 0);
  const max = niceMax(Math.max(...vals));
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => f * max);
  const id = useId();

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`${id}-t`} className="font-sans text-base font-semibold">
            Performance
          </h2>
          <p className="tabular mt-1 text-[1.75rem] leading-none font-semibold tracking-[-0.02em] md:text-[2rem]">{fmt(s.kind, total)}</p>
          <p className="mt-1 text-micro text-grey-500">{s.label}, last 12 months</p>
        </div>
        <span className="rounded-pill border border-grey-200 px-3 py-1.5 text-micro font-semibold text-grey-700">Last 12 months</span>
      </div>

      <div role="group" aria-label="Measure" className="mt-4 inline-flex gap-1 rounded-pill bg-grey-100 p-1">
        {series.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-pressed={x.key === key}
            onClick={() => setKey(x.key)}
            className={cn(
              "min-h-9 rounded-pill px-3.5 text-micro font-semibold transition-colors duration-[200ms]",
              x.key === key ? "bg-white text-grey-950 shadow-panel" : "text-grey-500 hover:text-grey-950",
            )}
          >
            {x.label}
          </button>
        ))}
      </div>

      <div
        tabIndex={0}
        role="group"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-help`}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setIdx((i) => Math.min(i + 1, vals.length - 1));
          else if (e.key === "ArrowLeft") setIdx((i) => Math.max(i - 1, 0));
          else return;
          e.preventDefault();
        }}
        className="relative mt-6 grid grid-cols-[2.75rem_1fr] rounded-card outline-offset-4"
      >
        <span id={`${id}-help`} className="sr-only">
          Use the left and right arrow keys to read each month.
        </span>
        <span className="sr-only" aria-live="polite">
          {months[idx]}: {fmt(s.kind, vals[idx]!)}
        </span>
        <div aria-hidden="true" className="flex h-52 flex-col justify-between pb-0 text-[0.6875rem] text-grey-500 md:h-64">
          {ticks.map((t) => (
            <span key={t} className="tabular -translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
              {short(s.kind, t)}
            </span>
          ))}
        </div>
        <div aria-hidden="true" className="relative h-52 md:h-64">
          <div className="absolute inset-0 flex flex-col justify-between">
            {ticks.map((t) => (
              <span key={t} className="border-t border-dashed border-grey-200" />
            ))}
          </div>
          <div className="absolute inset-0 grid grid-cols-12 items-end gap-1.5 md:gap-2.5">
            {vals.map((v, i) => {
              const on = i === idx;
              return (
                <div key={`${key}-${i}`} className="relative flex h-full items-end" onPointerEnter={() => setIdx(i)}>
                  {on && (
                    <span className="tabular absolute bottom-[calc(var(--h)+0.5rem)] left-1/2 z-10 -translate-x-1/2 rounded-input bg-grey-950 px-2.5 py-1.5 text-[0.75rem] font-semibold whitespace-nowrap text-white" style={{ "--h": `${(v / max) * 100}%` } as React.CSSProperties}>
                      {fmt(s.kind, v)}
                      <span className="absolute top-full left-1/2 -translate-x-1/2 border-x-[5px] border-t-[5px] border-x-transparent border-t-grey-950" />
                    </span>
                  )}
                  <span
                    className={cn(
                      "block w-full origin-bottom rounded-[10px] motion-safe:animate-bar-grow transition-colors duration-[200ms]",
                      on ? "bg-gradient-to-t from-pink-100 via-pink-300 to-pink-500" : "bg-grey-100 hover:bg-grey-200",
                    )}
                    style={{ height: `${Math.max((v / max) * 100, 2)}%`, animationDelay: `${i * 40}ms` }}
                  />
                </div>
              );
            })}
          </div>
        </div>
        <span />
        <div aria-hidden="true" className="mt-2 grid grid-cols-12 gap-1.5 text-center text-[0.6875rem] md:gap-2.5">
          {months.map((m, i) => (
            <span key={m} className={cn(i === idx ? "font-bold text-grey-950" : "text-grey-500")}>
              {m.slice(0, 1)}
              <span className="hidden sm:inline">{m.slice(1)}</span>
            </span>
          ))}
        </div>
      </div>

      <table className="sr-only">
        <caption>{s.label} by month</caption>
        <tbody>
          {months.map((m, i) => (
            <tr key={m}>
              <th scope="row">{m}</th>
              <td>{fmt(s.kind, vals[i]!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
