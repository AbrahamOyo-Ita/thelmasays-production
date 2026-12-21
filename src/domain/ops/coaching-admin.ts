import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type CoachingBookingDetail = { id: string; reference: string; status: string; scheduled_start_at: Date;
  scheduled_end_at: Date; customer_name: string; session_name: string; mode: string; meeting_link: string | null;
  reminder_24_at: Date | null; reminder_1_at: Date | null; reservation_status: string };
export async function getCoachingBookingDetail(actor: Actor, id: string): Promise<CoachingBookingDetail | null> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<CoachingBookingDetail>(`select b.id,b.reference,b.status::text,
      b.scheduled_start_at,b.scheduled_end_at,c.full_name customer_name,t.name session_name,t.mode::text,
      d.meeting_link,d.reminder_24_at,d.reminder_1_at,r.status::text reservation_status
      from ops.bookings b join crm.customers c on c.id=b.customer_id
      join ops.coaching_booking_details d on d.booking_id=b.id
      join ops.coaching_session_types t on t.id=d.session_type_id
      join ops.resource_reservations r on r.id=d.reservation_id
      where b.id=$1 and b.kind='coaching'`, [id]);
    return rows[0] ?? null;
  });
}
