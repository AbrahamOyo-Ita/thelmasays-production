import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type EngagementDetail = { id: string; reference: string; status: string; kind: string;
  scheduled_start_at: Date | null; scheduled_end_at: Date | null; customer_name: string;
  event_name: string; venue: string; city: string; contact_name: string | null; contact_phone: string | null;
  dress_code: string | null; arrival_at: Date | null; run_sheet_filename: string | null;
  consent_source: string | null; consent_at: Date | null; portfolio_title: string | null;
  portfolio_summary: string | null; published_at: Date | null; canWrite: boolean; canPublish: boolean };
export async function getEngagementDetail(actor: Actor, id: string): Promise<EngagementDetail | null> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<EngagementDetail>(`select b.id,b.reference,b.status::text,b.kind::text,
      b.scheduled_start_at,b.scheduled_end_at,c.full_name customer_name,e.event_name,e.venue,e.city,
      d.contact_name,d.contact_phone,d.dress_code,d.arrival_at,d.run_sheet_filename,
      d.consent_source,d.consent_at,d.portfolio_title,d.portfolio_summary,d.published_at,
      core.auth_has_permission('booking.write',b.business_unit_id) "canWrite",
      core.auth_has_permission('content.write',b.business_unit_id) "canPublish"
      from ops.bookings b join crm.customers c on c.id=b.customer_id
      join ops.engagement_requests e on e.enquiry_id=b.enquiry_id
      left join ops.engagement_delivery d on d.booking_id=b.id
      where b.id=$1 and b.kind='engagement'`, [id]);
    return rows[0] ?? null;
  });
}
