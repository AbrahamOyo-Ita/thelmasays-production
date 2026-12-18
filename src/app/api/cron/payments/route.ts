import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { reverifyPendingIntents } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** FND-PAY-08: called every 15 minutes by Supabase Cron (pg_net) or Vercel Cron with CRON_SECRET. */
export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  const provider = getPaymentProvider();
  if (!provider) return NextResponse.json({ skipped: "no provider" });
  const result = await reverifyPendingIntents(provider);
  return NextResponse.json(result);
}
