import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type CalendarReservation = { id: string; kind: string; status: string; starts_at: Date;
  ends_at: Date; booking_id: string | null; enquiry_id: string | null; expires_at: Date | null };
export type CalendarRule = { id: string; weekday: number; local_start: string; local_end: string; active: boolean };
export type CalendarException = { id: string; local_date: string; closed: boolean; local_start: string | null;
  local_end: string | null; reason: string | null };

export async function getAdminCalendar(actor: Actor, start: Date, end: Date) {
  return withTx(actor, async (tx) => {
    const reservations = await tx.query<CalendarReservation>(`select id,kind::text,status::text,starts_at,ends_at,
      booking_id,enquiry_id,expires_at from ops.resource_reservations
      where starts_at < $2 and ends_at > $1 order by starts_at`, [start, end]);
    const rules = await tx.query<CalendarRule>(`select id,weekday,local_start::text,local_end::text,active
      from ops.availability_rules order by weekday,local_start`);
    const exceptions = await tx.query<CalendarException>(`select id,local_date::text,closed,
      local_start::text,local_end::text,reason from ops.availability_exceptions
      where local_date between ($1 at time zone 'Africa/Lagos')::date and ($2 at time zone 'Africa/Lagos')::date
      order by local_date`, [start, end]);
    const permission = await tx.query<{ can_manage: boolean; can_rotate: boolean }>(
      `select core.auth_has_permission('calendar.manage',null) can_manage,
        exists(select 1 from core.staff_memberships m join core.roles r on r.id=m.role_id
          where m.user_id=auth.uid() and r.key='owner') can_rotate`);
    return { reservations: reservations.rows, rules: rules.rows, exceptions: exceptions.rows,
      canManage: permission.rows[0]?.can_manage ?? false, canRotate: permission.rows[0]?.can_rotate ?? false };
  });
}
