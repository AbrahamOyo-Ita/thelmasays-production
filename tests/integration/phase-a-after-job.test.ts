import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { newGuestToken } from "@/lib/guest-token";
import { adminDb, count, createUser, userActor } from "./helpers";

describe("Phase A after-job journey", () => {
  it("completes with a manager waiver, accepts one review, and resolves an in-window dispute", async () => {
    const manager = await createUser("unit_manager", "crystal-clean", "Job Manager");
    const staff = await createUser("field_staff", "crystal-clean", "Job Staff");
    const { hash } = newGuestToken();
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const e = await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id, reference from crm.fn_intake_enquiry('crystal-clean', 'deep', 'web_form', 'Job Guest', $1, null)",
        [`${randomUUID()}@example.test`],
      );
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [e.rows[0]!.enquiry_id, hash]);
      const b = await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.rows[0]!.enquiry_id, randomUUID()]);
      await tx.query("update ops.bookings set status = 'confirmed', scheduled_start_at = now() - interval '2 hours', scheduled_end_at = now() + interval '1 hour' where id = $1", [b.rows[0]!.id]);
      return { id: b.rows[0]!.id, reference: e.rows[0]!.reference };
    });
    await withTx(userActor(manager), (tx) => tx.query(
      "select ops.fn_assign_staff($1, $2, (select scheduled_start_at from ops.bookings where id = $1), (select scheduled_end_at from ops.bookings where id = $1), $3)",
      [setup.id, staff.id, randomUUID()],
    ));
    await withTx(userActor(staff), (tx) => tx.query("select ops.fn_start_job($1)", [setup.id]));
    await expect(withTx(userActor(staff), (tx) => tx.query(
      "select ops.fn_complete_job($1, null, false, null)", [setup.id],
    ))).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await withTx(userActor(manager), (tx) => tx.query(
      "select ops.fn_complete_job($1, null, true, 'Customer requested no photo')", [setup.id],
    ));
    expect(await count("select 1 from core.domain_events where type = 'booking.completed' and aggregate_id = $1", [setup.id])).toBe(1);
    await expect(withTx({ kind: "anon" }, (tx) => tx.query(
      "select core.fn_submit_guest_review($1, decode(repeat('ff', 32), 'hex'), 5, 'Good work', $2)",
      [setup.reference, randomUUID()],
    ))).rejects.toMatchObject({ code: "NOT_FOUND" });
    const key = randomUUID();
    const review = await withTx({ kind: "anon" }, (tx) => tx.query<{ id: string }>(
      "select core.fn_submit_guest_review($1, $2, 5, 'Good work', $3) as id", [setup.reference, hash, key],
    ));
    const replay = await withTx({ kind: "anon" }, (tx) => tx.query<{ id: string }>(
      "select core.fn_submit_guest_review($1, $2, 5, 'Good work', $3) as id", [setup.reference, hash, key],
    ));
    expect(replay.rows[0]!.id).toBe(review.rows[0]!.id);
    expect(await count("select 1 from core.domain_events where type = 'booking.reviewed' and aggregate_id = $1", [setup.id])).toBe(1);
    await withTx({ kind: "anon" }, (tx) => tx.query("select core.fn_open_guest_dispute($1, $2, 'A missed detail')", [setup.reference, hash]));
    expect((await adminDb().query("select status from ops.bookings where id = $1", [setup.id])).rows[0]?.status).toBe("disputed");
    await withTx(userActor(manager), (tx) => tx.query("select ops.fn_resolve_dispute($1, 'completed', 'Resolved with guest')", [setup.id]));
    expect((await adminDb().query("select status from ops.bookings where id = $1", [setup.id])).rows[0]?.status).toBe("completed");
  });
});
