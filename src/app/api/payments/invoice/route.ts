import { NextResponse } from "next/server";
import { startInvoiceCheckout } from "@/domain/fin/invoice-checkout";
import { getPaymentProvider } from "@/domain/fin/providers";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { absoluteUrl } from "@/lib/site";
import { z } from "@/lib/zod";

const schema = z.object({ number: z.string().regex(/^INV-\d{4}-\d{6}$/i), token: z.string().length(43) });

/** POST /api/payments/invoice: pay a private pay link online (D-082). The amount always comes from the invoice. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    const provider = getPaymentProvider();
    if (!provider) throw new DomainError("SERVICE_UNAVAILABLE", "Online payment is not available right now. Pay by bank transfer instead.");
    const json: unknown = await request.json().catch(() => null);
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new DomainError("VALIDATION_FAILED", "Check the payment link and try again.");
    const raw = json as Record<string, unknown>;
    const result = await startInvoiceCheckout({
      ...parsed.data, idempotencyKey: key, origin: absoluteUrl("/").replace(/\/$/, ""), provider,
      clientSentAmount: raw.amount ?? raw.amountKobo, requestId,
    });
    return NextResponse.json(
      { reference: result.reference, authorizationUrl: result.authorizationUrl, expiresAt: result.expiresAt },
      { headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
