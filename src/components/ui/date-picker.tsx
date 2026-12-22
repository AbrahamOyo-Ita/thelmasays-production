"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatClock, formatDate, lagosDate, lagosIso, lagosParts } from "@/lib/time";
import { Popover, triggerClass } from "./popover";

/* ------------------------------------------------------------------ date maths on YYYY-MM-DD strings (UTC, no zone drift) */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = [
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
  ["Su", "Sunday"],
] as const;

const toUtc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const toYmd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => toYmd(new Date(toUtc(ymd).getTime() + n * 86_400_000));
function addMonths(ymd: string, n: number): string {
  const d = toUtc(ymd);
  const day = d.getUTCDate();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return toYmd(t);
}
const mondayIndex = (ymd: string) => (toUtc(ymd).getUTCDay() + 6) % 7;
const isValidYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s).getTime());
const longLabel = (ymd: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(toUtc(ymd));

/* ------------------------------------------------------------------ calendar */

/** Month grid, Monday first, with full keyboard support (arrows, Home, End, Page Up, Page Down). */
export function Calendar({ value, onSelect, min, max, autoFocus = false }: { value: string; onSelect: (ymd: string) => void; min?: string; max?: string; autoFocus?: boolean }) {
  const today = lagosDate();
  const clamp = useCallback((ymd: string) => (min && ymd < min ? min : max && ymd > max ? max : ymd), [min, max]);
  const [focus, setFocus] = useState(() => clamp(isValidYmd(value) ? value : today));
  const [month, setMonth] = useState(() => focus.slice(0, 7));
  const grid = useRef<HTMLTableElement>(null);
  const keyboard = useRef(autoFocus);
  const titleId = useId();

  const days = useMemo(() => {
    const first = `${month}-01`;
    const start = addDays(first, -mondayIndex(first));
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month]);
  const weeks = useMemo(() => Array.from({ length: days[35]!.slice(0, 7) === month ? 6 : 5 }, (_, w) => days.slice(w * 7, w * 7 + 7)), [days, month]);

  useEffect(() => {
    if (!keyboard.current) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, month]);

  const disabled = (d: string) => Boolean((min && d < min) || (max && d > max));

  function go(next: string) {
    const n = clamp(next);
    keyboard.current = true;
    setFocus(n);
    if (n.slice(0, 7) !== month) setMonth(n.slice(0, 7));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const map: Record<string, () => string> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      Home: () => addDays(focus, -mondayIndex(focus)),
      End: () => addDays(focus, 6 - mondayIndex(focus)),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
    };
    if (map[e.key]) {
      e.preventDefault();
      go(map[e.key]!());
    }
  }

  const [y, m] = month.split("-").map(Number) as [number, number];
  const prevDisabled = Boolean(min && `${month}-01` <= min);
  const nextDisabled = Boolean(max && addDays(addMonths(`${month}-01`, 1), -1) >= max);
  const shift = (n: number) => {
    keyboard.current = false;
    const next = clamp(addMonths(focus, n));
    setFocus(next);
    setMonth(next.slice(0, 7));
  };

  return (
    <div className="w-[19.75rem] p-3">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <p id={titleId} aria-live="polite" className="font-display text-[1.125rem] leading-none">
          {MONTHS[m - 1]} <span className="text-grey-500">{y}</span>
        </p>
        <div className="flex gap-1">
          {([
            [-1, "Previous month", prevDisabled, "M10 4 6 8l4 4"],
            [1, "Next month", nextDisabled, "M6 4l4 4-4 4"],
          ] as const).map(([n, label, off, d]) => (
            <button key={label} type="button" aria-label={label} disabled={off} onClick={() => shift(n)} className="flex size-11 items-center justify-center rounded-full text-grey-700 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-grey-950 disabled:opacity-30">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </div>
      <table ref={grid} role="grid" aria-labelledby={titleId} className="w-full border-collapse" onKeyDown={onKeyDown}>
        <thead>
          <tr>
            {WEEKDAYS.map(([s, l]) => (
              <th key={s} scope="col" className="h-8 text-center text-micro font-semibold text-grey-500">
                <abbr title={l} className="no-underline">
                  {s}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const out = d.slice(0, 7) !== month;
                const sel = d === value;
                const off = disabled(d);
                return (
                  <td key={d} role="gridcell" aria-selected={sel} className="p-0 text-center">
                    <button
                      type="button"
                      data-day={d}
                      tabIndex={d === focus ? 0 : -1}
                      disabled={off}
                      aria-label={`${longLabel(d)}${d === today ? ", today" : ""}`}
                      aria-current={d === today ? "date" : undefined}
                      onClick={() => {
                        setFocus(d);
                        onSelect(d);
                      }}
                      className={cn(
                        "tabular relative mx-auto flex size-11 items-center justify-center rounded-full text-ui transition-colors duration-[200ms]",
                        sel ? "bg-burgundy-700 font-semibold text-white" : "hover:bg-pink-50",
                        !sel && out && "text-grey-500",
                        !sel && d === today && "font-semibold text-burgundy-700",
                        off && "cursor-not-allowed text-grey-300 line-through decoration-grey-300 hover:bg-transparent",
                      )}
                    >
                      {Number(d.slice(8))}
                      {d === today && !sel && <span aria-hidden="true" className="absolute bottom-1.5 size-1 rounded-full bg-burgundy-700" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ shared trigger and panel behaviour */

function CalendarIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-grey-700">
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </svg>
  );
}

type TriggerAria = { "aria-invalid"?: boolean | "true" | "false"; "aria-describedby"?: string };

function usePanel() {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);
  const onPanelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      // Close only the picker, never a surrounding dialog.
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  };
  const onPanelBlur = (e: React.FocusEvent) => {
    const to = e.relatedTarget as Node | null;
    if (to && !panel.current?.contains(to) && !trigger.current?.contains(to)) close();
  };
  return { trigger, panel, open, setOpen, close, onPanelKeyDown, onPanelBlur };
}

/* ------------------------------------------------------------------ date picker */

/** Date only. Value and min are YYYY-MM-DD. Shows "18 Dec 2026". */
export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = "Choose a date",
  name,
  clearable = true,
  ...aria
}: { id?: string; value: string; onChange: (ymd: string) => void; min?: string; max?: string; placeholder?: string; name?: string; clearable?: boolean } & TriggerAria) {
  const { trigger, panel, open, setOpen, close, onPanelKeyDown, onPanelBlur } = usePanel();
  const autoId = useId();
  const today = lagosDate();
  const todayAllowed = !(min && today < min) && !(max && today > max);
  const pick = (d: string) => {
    onChange(d);
    close(true);
  };
  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${autoId}-panel`}
        aria-invalid={aria["aria-invalid"] === true || aria["aria-invalid"] === "true" ? true : undefined}
        aria-describedby={aria["aria-describedby"]}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => e.key === "ArrowDown" && !open && (e.preventDefault(), setOpen(true))}
        className={triggerClass}
      >
        <CalendarIcon />
        <span className={cn("min-w-0 flex-1 truncate", !value && "text-grey-500")}>{value && isValidYmd(value) ? formatDate(toUtc(value)) : placeholder}</span>
        {value && <span className="sr-only">, change date</span>}
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover anchorRef={trigger} open={open} onClose={() => close()}>
        <div ref={panel} id={`${autoId}-panel`} role="dialog" aria-label="Choose a date" onKeyDown={onPanelKeyDown} onBlur={onPanelBlur}>
          {open && <Calendar value={value} onSelect={pick} min={min} max={max} autoFocus />}
          <div className="flex items-center justify-between gap-2 border-t border-grey-200 px-3 py-2">
            <button type="button" disabled={!todayAllowed} onClick={() => pick(today)} className="min-h-11 rounded-input px-3 text-small font-semibold text-burgundy-700 hover:bg-pink-50 disabled:opacity-40">
              Today
            </button>
            {clearable && value && (
              <button type="button" onClick={() => pick("")} className="min-h-11 rounded-input px-3 text-small font-semibold text-grey-700 hover:bg-grey-100">
                Clear
              </button>
            )}
          </div>
        </div>
      </Popover>
    </>
  );
}

/* ------------------------------------------------------------------ date and time picker */

const STEP_MINUTES = 15;
const ALL_TIMES = Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, i) => {
  const mins = i * STEP_MINUTES;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
});

/**
 * Date and time in Lagos. Value is an ISO string with the +01:00 offset, or "". With futureOnly, past days
 * and past times today cannot be chosen. Shows "18 Dec 2026, 2:00 PM".
 */
export function DateTimePicker({
  id,
  value,
  onChange,
  futureOnly = false,
  placeholder = "Choose a date and time",
  defaultTime = "09:00",
  clearable = true,
  ...aria
}: { id?: string; value: string; onChange: (iso: string) => void; futureOnly?: boolean; placeholder?: string; defaultTime?: string; clearable?: boolean } & TriggerAria) {
  const { trigger, panel, open, setOpen, close, onPanelKeyDown, onPanelBlur } = usePanel();
  const autoId = useId();
  const parts = lagosParts(value);
  const [draftDate, setDraftDate] = useState(parts?.date ?? "");
  // "Now" is captured when the picker opens, so render stays pure.
  const [nowTime, setNowTime] = useState("00:00");
  const times = useRef<HTMLDivElement>(null);
  const today = lagosDate();
  const date = draftDate || parts?.date || "";
  const time = parts?.date === date ? parts.time : "";
  const list = time && !ALL_TIMES.includes(time) ? [...ALL_TIMES, time].sort() : ALL_TIMES;
  const timeOff = (t: string) => futureOnly && date === today && t <= nowTime;

  function toggle() {
    if (!open) {
      setDraftDate(lagosParts(value)?.date ?? "");
      setNowTime(lagosParts(new Date(Date.now() + 60_000).toISOString())?.time ?? "00:00");
    }
    setOpen(!open);
  }

  // Scroll the time list to the chosen or default time.
  useEffect(() => {
    if (!open) return;
    const target = time || defaultTime;
    const el = times.current?.querySelector<HTMLElement>(`[data-time="${target}"]`);
    if (el && times.current) times.current.scrollTop = el.offsetTop - times.current.clientHeight / 2 + el.clientHeight / 2;
  }, [open, date, time, defaultTime]);

  function pickDate(d: string) {
    setDraftDate(d);
    const keep = parts?.time ?? defaultTime;
    const ok = !(futureOnly && d === today && keep <= nowTime);
    if (ok) onChange(lagosIso(d, keep));
    else times.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }

  function pickTime(t: string) {
    if (!date) return;
    onChange(lagosIso(date, t));
    close(true);
  }

  function onTimesKey(e: React.KeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const buttons = [...(times.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const n = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    buttons[n]?.focus();
  }

  const shown = parts ? `${formatDate(toUtc(parts.date))}, ${formatClock(parts.time)}` : placeholder;
  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${autoId}-panel`}
        aria-invalid={aria["aria-invalid"] === true || aria["aria-invalid"] === "true" ? true : undefined}
        aria-describedby={aria["aria-describedby"]}
        onClick={toggle}
        onKeyDown={(e) => e.key === "ArrowDown" && !open && (e.preventDefault(), toggle())}
        className={triggerClass}
      >
        <CalendarIcon />
        <span className={cn("min-w-0 flex-1 truncate", !parts && "text-grey-500")}>{shown}</span>
        {parts && <span className="shrink-0 text-micro text-grey-500">Lagos</span>}
      </button>
      <Popover anchorRef={trigger} open={open} onClose={() => close()}>
        <div ref={panel} id={`${autoId}-panel`} role="dialog" aria-label="Choose a date and time" onKeyDown={onPanelKeyDown} onBlur={onPanelBlur} className="max-w-[calc(100vw-1rem)]">
          <div className="flex flex-col sm:flex-row">
            {open && <Calendar value={date} onSelect={pickDate} min={futureOnly ? today : undefined} autoFocus />}
            <div className="flex flex-col border-t border-grey-200 sm:w-36 sm:border-t-0 sm:border-l">
              <p id={`${autoId}-time`} className="px-3 pt-3 pb-2 text-small font-semibold text-grey-500">
                Time
              </p>
              {date ? (
                <div ref={times} role="group" aria-labelledby={`${autoId}-time`} onKeyDown={onTimesKey} className="relative flex max-h-40 flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 pb-2 sm:max-h-[19rem]">
                  {list.map((t) => {
                    const sel = t === time;
                    return (
                      <button
                        key={t}
                        type="button"
                        data-time={t}
                        disabled={timeOff(t)}
                        aria-pressed={sel}
                        tabIndex={sel || (!time && t === defaultTime) ? 0 : -1}
                        onClick={() => pickTime(t)}
                        className={cn(
                          "tabular flex min-h-10 shrink-0 items-center rounded-input px-3 text-left text-ui transition-colors duration-[200ms]",
                          sel ? "bg-burgundy-700 font-semibold text-white" : "hover:bg-pink-50 focus-visible:bg-pink-50",
                          "disabled:cursor-not-allowed disabled:text-grey-300 disabled:hover:bg-transparent",
                        )}
                      >
                        {formatClock(t)}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="px-3 pb-3 text-small text-grey-500">Pick a day first.</p>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-grey-200 px-3 py-2">
            <p className="text-micro text-grey-500">Lagos time (WAT)</p>
            <div className="flex gap-1">
              {clearable && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setDraftDate("");
                    close(true);
                  }}
                  className="min-h-11 rounded-input px-3 text-small font-semibold text-grey-700 hover:bg-grey-100"
                >
                  Clear
                </button>
              )}
              <button type="button" onClick={() => close(true)} className="min-h-11 rounded-input px-3 text-small font-semibold text-burgundy-700 hover:bg-pink-50">
                Done
              </button>
            </div>
          </div>
        </div>
      </Popover>
    </>
  );
}
