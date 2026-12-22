export const TZ = "Africa/Lagos";

/** 18 Dec 2026 */
export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(d);
}

/** 2:00 PM */
export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(d);
}

/** Calendar date in Lagos as YYYY-MM-DD. */
export function lagosDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/**
 * Lagos is UTC+1 all year (no daylight saving), so wall time converts with a fixed offset.
 * lagosParts("2026-12-18T13:00:00Z") → { date: "2026-12-18", time: "14:00" }
 */
export function lagosParts(iso: string): { date: string; time: string } | null {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return null;
  const l = new Date(d.getTime() + 60 * 60 * 1000).toISOString();
  return { date: l.slice(0, 10), time: l.slice(11, 16) };
}

/** lagosIso("2026-12-18", "14:00") → "2026-12-18T14:00:00+01:00" */
export function lagosIso(date: string, time: string): string {
  return `${date}T${time}:00+01:00`;
}

/** "14:30" → "2:30 PM" */
export function formatClock(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
