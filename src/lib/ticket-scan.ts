/** Pure helpers shared by the server and the door phone (works offline). */
export const TICKET_TOKEN = /^[A-Za-z0-9_-]{22}$/;

/** What a scanner read: a ticket URL from our QR, or the bare token. Anything else is not ours. */
export function tokenFromScan(text: string): string | null {
  const s = text.trim();
  if (TICKET_TOKEN.test(s)) return s;
  const m = /\/t\/([A-Za-z0-9_-]{22})(?:[/?#]|$)/.exec(s);
  return m ? m[1]! : null;
}
