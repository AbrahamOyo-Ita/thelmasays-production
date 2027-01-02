import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";

/** Staff view of online payments (D-082). RLS decides which businesses each person sees. */
export type OnlinePayment = {
  id: string; reference: string; status: "succeeded" | "exception" | "failed" | "reversed"; amountKobo: string; channel: string | null; paidAt: Date;
  unitName: string; number: string | null; customerName: string | null; disputed: boolean;
};
export type PaymentException = { id: string; kind: string; reference: string | null; unitName: string | null; expectedKobo: string | null; receivedKobo: string | null; createdAt: Date };

/** What each kind means and what to do about it, in the words staff see. */
export const EXCEPTION_HELP: Record<string, string> = {
  amount_mismatch: "The amount does not match the invoice. Refund it in Paystack, or agree the difference with the customer.",
  currency_mismatch: "Paid in another currency. Refund it in Paystack.",
  unknown_reference: "No invoice has this reference. Find the payment in Paystack.",
  paid_after_expiry: "Paid after the checkout expired. The money is on the invoice. Check the booking or ticket is still available.",
  invoice_void: "Paid on a cancelled invoice. Refund it in Paystack.",
  overpayment: "The invoice was already paid. Refund the extra in Paystack.",
};

export async function listOnlinePayments(actor: UserActor): Promise<{ recent: OnlinePayment[]; exceptions: PaymentException[] }> {
  return withTx(actor, async (tx) => {
    const recent = await tx.query<{ id: string; reference: string; status: OnlinePayment["status"]; amount: string; channel: string | null; paid_at: Date; unit: string; number: string | null; customer: string | null; disputed: boolean }>(
      `select t.id, t.reference, t.status, t.amount_kobo::text as amount, t.channel, coalesce(t.paid_at, t.created_at) as paid_at, u.name as unit, i.number,
         (select c.full_name from crm.customers c where c.id = i.customer_id) as customer,
         exists (select 1 from fin.disputes d where d.transaction_id = t.id and d.status = 'open') as disputed
       from fin.payment_transactions t join core.business_units u on u.id = t.business_unit_id
       left join fin.payment_intents pi on pi.id = t.intent_id left join fin.invoices i on i.id = pi.invoice_id
       where t.provider <> 'bank_transfer' order by t.created_at desc limit 20`);
    const exceptions = await tx.query<{ id: string; kind: string; reference: string | null; unit: string | null; expected: string | null; received: string | null; created_at: Date }>(
      `select x.id, x.kind, coalesce(pi.reference, t.reference) as reference, u.name as unit, x.expected_amount_kobo::text as expected,
         x.received_amount_kobo::text as received, x.created_at
       from fin.payment_exceptions x left join fin.payment_intents pi on pi.id = x.intent_id left join fin.payment_transactions t on t.id = x.transaction_id
       left join core.business_units u on u.id = x.business_unit_id where x.status = 'open' order by x.created_at limit 20`);
    return {
      recent: recent.rows.map((r) => ({ id: r.id, reference: r.reference, status: r.status, amountKobo: r.amount, channel: r.channel, paidAt: r.paid_at, unitName: r.unit, number: r.number, customerName: r.customer, disputed: r.disputed })),
      exceptions: exceptions.rows.map((x) => ({ id: x.id, kind: x.kind, reference: x.reference, unitName: x.unit, expectedKobo: x.expected, receivedKobo: x.received, createdAt: x.created_at })),
    };
  });
}
