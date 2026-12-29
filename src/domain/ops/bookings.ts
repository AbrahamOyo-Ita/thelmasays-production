import "server-only";
import { withTx, type Actor } from "@/lib/db/server";
import { DomainError } from "@/lib/db/errors";

export type BookingRow = {
  booking_id: string; reference: string; status: string; payment_status: string | null;
  business_unit_id: string; customer_name: string; service_key: string; address: string | null;
  landmark: string | null; access_notes: string | null; scheduled_start_at: Date | null;
  scheduled_end_at: Date | null; total_kobo: string | null; deposit_kobo: string | null;
  quote_id: string | null; order_id: string | null; deposit_invoice_id: string | null;
  completed_at: Date | null; out_of_area: boolean;
};
export type AssignmentRow = { id: string; staff_id: string; staff_name: string; starts_at: Date; ends_at: Date };
export type BookingDetail = { booking: BookingRow; assignments: AssignmentRow[]; history: { from_status: string | null; to_status: string; reason: string | null; created_at: Date }[]; pendingChanges: { id: string; kind: string; reason: string; requested_start_at: Date | null; requested_end_at: Date | null }[]; availableStaff: { id: string; full_name: string }[] };

export async function getOperationsBoard(actor: Actor): Promise<{ bookings: BookingRow[]; jobs: { booking_id: string; reference: string; status: string; starts_at: Date; customer_first_name: string }[] }> {
  return withTx(actor, async (tx) => {
    const bookings = await tx.query<BookingRow>(
      `select d.* from ops.bookings b cross join lateral ops.fn_booking_detail(b.id) d
       where b.business_unit_id = (select id from core.business_units where slug = 'crystal-clean')
       order by b.created_at desc limit 100`,
    );
    const jobs = await tx.query<{ booking_id: string; reference: string; status: string; starts_at: Date; customer_first_name: string }>(
      "select booking_id, reference, status::text, starts_at, customer_first_name from ops.fn_my_jobs() order by starts_at desc limit 25",
    );
    return { bookings: bookings.rows, jobs: jobs.rows };
  });
}

export async function getBookingDetail(actor: Actor, id: string): Promise<BookingDetail | null> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<BookingRow>("select * from ops.fn_booking_detail($1)", [id]);
    const booking = rows[0];
    if (!booking) return null;
    const assignments = await tx.query<AssignmentRow>(
      `select a.id, a.staff_id, coalesce(p.full_name, 'Team member') as staff_name, a.starts_at, a.ends_at
       from ops.booking_assignments a join core.profiles p on p.id = a.staff_id
       where a.booking_id = $1 and a.cancelled_at is null order by a.starts_at`, [id],
    );
    const history = await tx.query<BookingDetail["history"][number]>(
      "select from_status::text, to_status::text, reason, created_at from ops.booking_status_history where booking_id = $1 order by created_at", [id],
    );
    const pendingChanges = await tx.query<BookingDetail["pendingChanges"][number]>(
      "select id, kind::text, reason, requested_start_at, requested_end_at from ops.booking_change_requests where booking_id = $1 and status = 'requested' order by created_at", [id],
    );
    const staff = await tx.query<{ id: string; full_name: string }>(
      "select * from ops.fn_assignable_cleaners($1)", [booking.business_unit_id],
    );
    return { booking, assignments: assignments.rows, history: history.rows, pendingChanges: pendingChanges.rows, availableStaff: staff.rows };
  });
}

/** CLN-008: takes a team member off a booking that has not started, which frees their time for another job. */
export async function unassignCleaner(actor: Actor, bookingId: string, assignmentId: string): Promise<void> {
  await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ status: string }>(
      `select b.status::text from ops.bookings b join ops.booking_assignments a on a.booking_id = b.id
       where b.id = $1 and a.id = $2 and a.cancelled_at is null`, [bookingId, assignmentId],
    );
    if (!rows[0]) throw new DomainError("NOT_FOUND", "This team member is no longer on the booking.");
    if (!["confirmed", "assigned"].includes(rows[0].status)) {
      throw new DomainError("INVALID_TRANSITION", "The job has started, so the team can no longer change.");
    }
    await tx.query("select ops.fn_unassign_staff($1)", [assignmentId]);
  });
}

export async function getFieldJob(actor: Actor, id: string) {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ booking_id: string; reference: string; status: string; starts_at: Date; ends_at: Date;
      address: string; landmark: string; access_notes: string | null; customer_first_name: string; phone_masked: string | null }>(
      "select * from ops.fn_my_jobs() where booking_id = $1", [id],
    );
    return rows[0] ?? null;
  });
}
