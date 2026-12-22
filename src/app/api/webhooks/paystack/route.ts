import { NextResponse } from "next/server";
import { kickTickets } from "@/domain/evt/kick";
import { handlePaymentWebhook } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";

/** POST /api/webhooks/paystack. Signature first, then dedupe, Verify Transaction and one-transaction settlement. */
export async function POST(request: Request) {
  const provider = getPaymentProvider();
  if (!provider) return NextResponse.json({ received: false }, { status: 503 });
  const rawBody = await request.text();
  if (rawBody.length > 64_000) return NextResponse.json({ received: false }, { status: 413 });
  try {
    const outcome = await handlePaymentWebhook(provider, rawBody, request.headers);
    if (outcome.status === 200) kickTickets();
    return NextResponse.json(outcome.body, { status: outcome.status });
  } catch (error) {
    console.error("paystack webhook", error instanceof Error ? error.message : error);
    return NextResponse.json({ received: false }, { status: 500 });
  }
}
