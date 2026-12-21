import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type QuoteBuilder = {
  enquiry: { id: string; reference: string; service_key: string; customer_name: string; details: Record<string, unknown>;
    unit_id: string; unit_slug: string };
  bookingId: string | null;
  quote: { id: string; version: number; status: string; total_kobo: string | null; deposit_kobo: string | null;
    expires_at: Date | null; terms: string | null } | null;
  lines: { id: string; kind: string; label: string; quantity: number; unit_price_kobo: string; amount_kobo: string }[];
  catalogue: { id: string; kind: string; name: string; unit_price_kobo: string | null }[];
  engagement: { calendar_label: string; reservation_status: string | null } | null;
  termsSettings: { deposit_mode: string; deposit_percent: number; deposit_fixed_kobo: string | null; quote_valid_days: number } | null;
};

export async function getQuoteBuilder(actor: Actor, enquiryId: string): Promise<QuoteBuilder | null> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<QuoteBuilder["enquiry"]>(
      `select e.id, e.reference, e.service_key, c.full_name as customer_name, e.details,
         e.business_unit_id as unit_id, u.slug as unit_slug
       from crm.enquiries e join crm.customers c on c.id = e.customer_id
       join core.business_units u on u.id=e.business_unit_id
       where e.id = $1 and u.slug in ('crystal-clean','compere','speaking','productions')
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
      "select id, kind::text, name, unit_price_kobo from ops.cleaning_catalogue where business_unit_id = $1 and active order by kind, name",
      [enquiry.unit_id],
    );
    const engagement = enquiry.unit_slug === "crystal-clean" ? null : await tx.query<NonNullable<QuoteBuilder["engagement"]>>(
      `select er.calendar_label::text,
        (select r.status::text from ops.resource_reservations r where r.enquiry_id=er.enquiry_id
         order by r.created_at desc limit 1) as reservation_status
       from ops.engagement_requests er where er.enquiry_id=$1`, [enquiryId],
    );
    const terms = enquiry.unit_slug === "crystal-clean" ? null : await tx.query<NonNullable<QuoteBuilder["termsSettings"]>>(
      "select deposit_mode::text,deposit_percent,deposit_fixed_kobo,quote_valid_days from ops.quote_terms_settings where business_unit_id=$1",
      [enquiry.unit_id],
    );
    const booking = await tx.query<{ id: string }>("select id from ops.bookings where enquiry_id = $1", [enquiryId]);
    return { enquiry, quote, lines: lines.rows, catalogue: catalogue.rows, bookingId: booking.rows[0]?.id ?? null,
      engagement: engagement?.rows[0] ?? null, termsSettings: terms?.rows[0] ?? null };
  });
}
