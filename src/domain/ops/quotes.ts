import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type QuoteBuilder = {
  enquiry: { id: string; reference: string; service_key: string; customer_name: string; details: Record<string, unknown> };
  bookingId: string | null;
  quote: { id: string; version: number; status: string; total_kobo: string | null; deposit_kobo: string | null;
    expires_at: Date | null; terms: string | null } | null;
  lines: { id: string; kind: string; label: string; quantity: number; unit_price_kobo: string; amount_kobo: string }[];
  catalogue: { id: string; kind: string; name: string; unit_price_kobo: string | null }[];
};

export async function getQuoteBuilder(actor: Actor, enquiryId: string): Promise<QuoteBuilder | null> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<QuoteBuilder["enquiry"]>(
      `select e.id, e.reference, e.service_key, c.full_name as customer_name, e.details
       from crm.enquiries e join crm.customers c on c.id = e.customer_id
       where e.id = $1 and e.business_unit_id = (select id from core.business_units where slug = 'crystal-clean')
         and core.auth_has_permission('quote.write', e.business_unit_id)`, [enquiryId],
    );
    const enquiry = rows[0];
    if (!enquiry) return null;
    const q = await tx.query<NonNullable<QuoteBuilder["quote"]>>(
      "select id, version, status::text, total_kobo, deposit_kobo, expires_at, terms from ops.quotes where enquiry_id = $1 order by version desc limit 1", [enquiryId],
    );
    const quote = q.rows[0] ?? null;
    const lines = quote ? await tx.query<QuoteBuilder["lines"][number]>(
      "select id, kind::text, label, quantity, unit_price_kobo, amount_kobo from ops.quote_lines where quote_id = $1 order by created_at, id", [quote.id],
    ) : { rows: [] };
    const catalogue = await tx.query<QuoteBuilder["catalogue"][number]>(
      "select id, kind::text, name, unit_price_kobo from ops.cleaning_catalogue where business_unit_id = (select id from core.business_units where slug = 'crystal-clean') and active order by kind, name",
    );
    const booking = await tx.query<{ id: string }>("select id from ops.bookings where enquiry_id = $1", [enquiryId]);
    return { enquiry, quote, lines: lines.rows, catalogue: catalogue.rows, bookingId: booking.rows[0]?.id ?? null };
  });
}
