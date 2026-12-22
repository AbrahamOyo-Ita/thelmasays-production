import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { createUser, userActor } from "./helpers";

describe("coaching session administration", () => {
  it("requires calendar permission and hides an unapproved fee", async () => {
    const other = await createUser("unit_manager", "productions");
    const data = { key: "admin-test-session", name: "Admin test", description: "Test session", duration_minutes: 60,
      mode: "virtual", fee_kobo: "2000000", fee_approved: false, minimum_notice_minutes: 60,
      buffer_before_minutes: 15, buffer_after_minutes: 15, hold_minutes: 15,
      prep_notes: "", cancellation_policy: "", reschedule_cutoff_hours: 24, enquiry_only: false, active: true };
    const save = (actor: ReturnType<typeof userActor>, feeApproved = false) => withTx(actor, (tx) =>
      tx.query("select ops.fn_save_coaching_session_type($1::jsonb)", [JSON.stringify({ ...data, fee_approved: feeApproved })]));
    await expect(save(userActor(other,"aal2"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const owner = await createUser("owner");
    await save(userActor(owner,"aal2"));
    const publicBefore = await withTx({ kind: "anon" }, (tx) => tx.query<{ fee_kobo: string | null }>(
      "select fee_kobo from core.fn_public_coaching_session_types() where key='admin-test-session'"));
    expect(publicBefore.rows[0]!.fee_kobo).toBeNull();
    await save(userActor(owner,"aal2"), true);
    const publicAfter = await withTx({ kind: "anon" }, (tx) => tx.query<{ fee_kobo: string | null }>(
      "select fee_kobo from core.fn_public_coaching_session_types() where key='admin-test-session'"));
    expect(publicAfter.rows[0]!.fee_kobo).toBe("2000000");
  });
});
