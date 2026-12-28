import { z } from "@/lib/zod";

/**
 * NFR / PRD section 22: errors with PII scrubbing on. Browser errors are reduced to an error name, a scrubbed message
 * and a few `file:line` frames before they leave the page, and scrubbed again on the server.
 */

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /\+?\d[\d\s().-]{6,}\d/g;
const LONG_NUMBER = /\d{6,}/g;
const QUERY = /\?[^\s)'"]*/g;
const TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;

/** Removes emails, phone numbers, long numbers, URL queries and token-like strings. */
export function scrub(text: string, max = 300): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(QUERY, "?[query]")
    .replace(PHONE, "[number]")
    .replace(LONG_NUMBER, "[number]")
    .replace(TOKEN, "[token]")
    .slice(0, max);
}

/** Keeps only `path:line:col` locations from a stack, at most `n` of them. */
export function frames(stack: string | undefined, n = 5): string[] {
  if (!stack) return [];
  const out: string[] = [];
  for (const line of stack.split("\n")) {
    const m = line.match(/(?:https?:\/\/[^/\s]+)?(\/[^\s():?]+):(\d+):(\d+)/);
    if (m) out.push(`${m[1]}:${m[2]}:${m[3]}`);
    if (out.length >= n) break;
  }
  return out;
}

export const ClientErrorReport = z.object({
  kind: z.enum(["error", "unhandledrejection", "boundary"]),
  name: z.string().max(80),
  message: z.string().max(500),
  frames: z.array(z.string().max(200)).max(5),
  path: z.string().max(200),
  digest: z.string().max(80).optional(),
});
export type ClientErrorReport = z.infer<typeof ClientErrorReport>;
