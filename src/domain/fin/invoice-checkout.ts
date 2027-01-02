import "server-only";
import { orderForInvoice } from "@/domain/evt/tickets";
import { registrationForInvoice } from "@/domain/ops/training";
import { DomainError } from "@/lib/db/errors";
import { guestInvoicePath } from "@/lib/guest-token";
import { getGuestInvoice } from "./bank-transfers";
import { startCheckout, type CheckoutResult } from "./payments";
import type { PaymentProvider } from "./providers";

/** A hold that ran out or was cancelled must not take money for something the customer may not get. */
const GONE = new Set(["expired", "cancelled"]);

/**
 * Online payment from a private pay link (D-082): tickets, training, HerHaven, vendors and production invoices all use it.
 * The token must belong to the invoice number, and the amount is whatever the invoice still owes.
 */
export async function startInvoiceCheckout(args: {
  number: string; token: string; idempotencyKey: string; origin: string; provider: PaymentProvider; clientSentAmount?: unknown; requestId?: string;
}): Promise<CheckoutResult> {
  const invoice = await getGuestInvoice(args.number, args.token);
  if (!invoice || invoice.invoiceStatus === "void") throw new DomainError("NOT_FOUND", "This payment link is not valid any more. Ask us for a new one.");
  const [order, seat] = await Promise.all([orderForInvoice(invoice.invoiceId), registrationForInvoice(invoice.invoiceId)]);
  const ranOut = (order && order.status === "reserved" && order.expiresAt && order.expiresAt <= new Date());
  if (ranOut || GONE.has(order?.status ?? "") || GONE.has(seat?.status ?? "")) {
    throw new DomainError("VALIDATION_FAILED", "The hold on this booking ran out. Book again, or message us so we can check what is left.");
  }
  return startCheckout({
    actor: { kind: "service" }, provider: args.provider, invoiceId: invoice.invoiceId, idempotencyKey: args.idempotencyKey,
    callbackUrl: args.origin + guestInvoicePath(invoice.number, args.token), clientSentAmount: args.clientSentAmount, requestId: args.requestId,
  });
}
