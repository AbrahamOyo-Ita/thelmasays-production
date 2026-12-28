export const TZ = "Africa/Lagos";

/** 18 Dec 2026 */
export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(d);
}

/** 2:00 PM */
export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(d);
}

/** Lagos wall-clock hour and minute. */
function lagosClock(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ }).format(d);
}

/** An event saved to start at 00:00 Lagos time has a date but no announced start time yet (D-065). */
export function startTimeAnnounced(startsAt: Date): boolean {
  return lagosClock(startsAt) !== "00:00";
}

/**
 * When an event happens, for pages, tickets and emails: "9 Jan 2027, 10:00 AM to 4:00 PM", or the date alone
 * ("9 Jan 2027, time to be announced") until staff set a start time.
 */
export function eventWhen(startsAt: Date, endsAt?: Date): string {
  const sameDay = !endsAt || formatDate(startsAt) === formatDate(endsAt);
  if (!startTimeAnnounced(startsAt)) {
    return sameDay ? `${formatDate(startsAt)}, time to be announced` : `${formatDate(startsAt)} to ${formatDate(endsAt!)}`;
  }
  if (!endsAt) return `${formatDate(startsAt)}, ${formatTime(startsAt)}`;
  return sameDay ? `${formatDate(startsAt)}, ${formatTime(startsAt)} to ${formatTime(endsAt)}` : `${formatDate(startsAt)} to ${formatDate(endsAt)}`;
}
