import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { getActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { absoluteUrl } from "@/lib/site";
import { startCheckout } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";

const body = z.object({
  invoiceId: z.uuid(),
  channel: z.enum(["card", "bank_transfer", "ussd", "bank"]).optional(),
});

/** POST /api/payments/initialize (PRD section 18). The amount always comes from the invoice. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    const actor = await getActor();
    if (actor.kind !== "user") throw new DomainError("UNAUTHENTICATED", "Sign in to pay this invoice.");
    const provider = getPaymentProvider();
    if (!provider) throw new DomainError("SERVICE_UNAVAILABLE", "Online payment is not available yet. Contact us to pay.");

    const json: unknown = await request.json().catch(() => null);
    const parsed = body.safeParse(json);
    if (!parsed.success) throw new DomainError("VALIDATION_FAILED", "Check the payment details and try again.");
    const raw = (json ?? {}) as Record<string, unknown>;
    const clientSentAmount = raw.amount ?? raw.amountKobo;

    const result = await startCheckout({
      actor,
      provider,
      invoiceId: parsed.data.invoiceId,
      channel: parsed.data.channel,
      idempotencyKey: key,
      callbackUrl: absoluteUrl(`/account/payments/return`),
      clientSentAmount,
      requestId,
    });
    return NextResponse.json(
      { reference: result.reference, authorizationUrl: result.authorizationUrl, expiresAt: result.expiresAt },
      { headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
