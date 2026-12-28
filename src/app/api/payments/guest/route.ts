import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { getPaymentProvider } from "@/domain/fin/providers";
import { startGuestCheckout } from "@/domain/ops/guest-payment";

const schema = z.object({
  reference: z.string().regex(/^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{5}$/),
  token: z.string().length(43),
  invoiceId: z.uuid(),
  channel: z.enum(["card","bank_transfer","ussd","bank"]).optional(),
});

export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    const provider = getPaymentProvider();
    if (!provider) throw new DomainError("SERVICE_UNAVAILABLE", "Online payment is not available yet. Contact us to pay.");
    const json: unknown = await request.json().catch(() => null);
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new DomainError("VALIDATION_FAILED", "Check the payment details and try again.");
    const raw = (json ?? {}) as Record<string, unknown>;
    const result = await startGuestCheckout({
      ...parsed.data, provider, idempotencyKey: key, origin: new URL(request.url).origin,
      clientSentAmount: raw.amount ?? raw.amountKobo, requestId,
    });
    return NextResponse.json({ authorizationUrl: result.authorizationUrl, reference: result.reference,
      expiresAt: result.expiresAt }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) { return errorResponse(error, requestId); }
}
