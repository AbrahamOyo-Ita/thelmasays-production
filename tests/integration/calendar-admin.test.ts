import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { adminDb, createUser, userActor } from "./helpers";

describe("admin calendar controls", () => {
  it("blocks time once, rejects overlap, and releases through a transition", async () => {
    const manager = await createUser("owner");
    const actor = userActor(manager, "aal2");
    const start = "2027-03-10 10:00+01";
    const end = "2027-03-10 11:00+01";
    const key = randomUUID();
    const block = async (requestKey: string) => withTx(actor, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "select ops.fn_block_calendar('personal',$1,$2,'Personal appointment',$3) id",
        [start, end, requestKey]);
      return rows[0]!.id;
    });
    const id = await block(key);
    expect(await block(key)).toBe(id);
    await expect(block(randomUUID())).rejects.toMatchObject({ code: "BOOKING_SLOT_UNAVAILABLE" });
    await withTx(actor, (tx) => tx.query("select ops.fn_reservation_transition($1,'released','Block removed')", [id]));
    expect(await block(randomUUID())).not.toBe(id);
  });

  it("enforces calendar management permission on availability changes", async () => {
    const coach = await createUser("unit_manager", "coaching");
    const actor = userActor(coach, "aal2");
    await expect(withTx(actor, (tx) => tx.query(
      "select ops.fn_set_availability_rule(2,'10:00','16:00',true)"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const owner = await createUser("owner");
    const rule = await withTx(userActor(owner,"aal2"), (tx) => tx.query<{ id: string }>(
      "select ops.fn_set_availability_rule(2,'10:00','16:00',true) id"));
    await withTx(userActor(owner,"aal2"), (tx) => tx.query(
      "select ops.fn_toggle_availability_rule($1,false)", [rule.rows[0]!.id]));
    const paused = await adminDb().query<{ active: boolean }>(
      "select active from ops.availability_rules where id=$1", [rule.rows[0]!.id]);
    expect(paused.rows[0]!.active).toBe(false);
    const changed = await withTx(userActor(owner,"aal2"), (tx) => tx.query<{ id: string }>(
      "select ops.fn_set_availability_exception('2027-03-11',true,null,null,'Travel') id"));
    const { rows } = await adminDb().query("select closed from ops.availability_exceptions where id=$1", [changed.rows[0]!.id]);
    expect(rows[0]).toMatchObject({ closed: true });
  });
});
