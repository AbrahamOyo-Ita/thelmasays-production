import { NextResponse } from "next/server";
import { cronAuthorised } from "@/lib/cron-auth";
import { kickTickets } from "@/domain/evt/kick";
import { reverifyPendingIntents, runRefunds } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";
import { alertTech } from "@/lib/alert";

/** FND-PAY-08, 09: settle payments whose webhook was lost and move refunds forward. Called every 15 minutes by Supabase Cron (pg_net) or Vercel Cron with CRON_SECRET. */
export async function GET(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  const provider = getPaymentProvider();
  if (!provider) return NextResponse.json({ skipped: "no provider" });
  const [payments, refunds] = await Promise.all([
    reverifyPendingIntents(provider).catch(async (e) => (await alertTech("payment_reverify", e), null)),
    runRefunds(provider).catch(async (e) => (await alertTech("refund_sweep", e), null)),
  ]);
  if (payments?.settled) kickTickets();
  return NextResponse.json({ ...payments, refunds }, { status: payments && refunds ? 200 : 500 });
}
