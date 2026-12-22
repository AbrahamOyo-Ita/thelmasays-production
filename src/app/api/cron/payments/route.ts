import { NextResponse } from "next/server";
import { cronAuthorised } from "@/lib/cron-auth";
import { reverifyPendingIntents } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";

/** FND-PAY-08: called every 15 minutes by Supabase Cron (pg_net) or Vercel Cron with CRON_SECRET. */
export async function GET(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  const provider = getPaymentProvider();
  if (!provider) return NextResponse.json({ skipped: "no provider" });
  const result = await reverifyPendingIntents(provider);
  return NextResponse.json(result);
}
