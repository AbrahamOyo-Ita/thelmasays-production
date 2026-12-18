import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Cron routes accept only `Authorization: Bearer CRON_SECRET` (Vercel Cron and Supabase pg_net both send it). */
export function cronAuthorised(request: Request, secret = process.env.CRON_SECRET): boolean {
  const given = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
