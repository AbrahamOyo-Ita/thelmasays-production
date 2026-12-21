import "server-only";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { hashGuestToken, guestStatusPath } from "@/lib/guest-token";
import { startCheckout, type Channel, type CheckoutResult } from "@/domain/fin/payments";
import type { PaymentProvider } from "@/domain/fin/providers";

/** A guest may start only the invoice on the booking attached to their live private enquiry token. */
export async function startGuestCheckout(args: {
  reference: string; token: string; invoiceId: string; channel?: Channel; idempotencyKey: string;
  origin: string; provider: PaymentProvider; clientSentAmount?: unknown; requestId?: string;
}): Promise<CheckoutResult> {
  const hash = hashGuestToken(args.token);
  if (!hash) throw new DomainError("NOT_FOUND", "Payment link not found.");
  await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{ invoice: string }>(
      "select core.fn_guest_checkout_invoice($1, $2, $3) as invoice",
      [args.reference, hash, args.invoiceId],
    );
    if (!rows[0]) throw new DomainError("NOT_FOUND", "Invoice not found for this booking.");
  });
  return startCheckout({
    actor: { kind: "service" }, provider: args.provider, invoiceId: args.invoiceId, channel: args.channel,
    idempotencyKey: args.idempotencyKey, callbackUrl: args.origin + guestStatusPath(args.reference, args.token),
    clientSentAmount: args.clientSentAmount, requestId: args.requestId,
  });
}
