import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { adminDb } from "../integration/helpers";

const start = "2027-02-03 10:00+01";
const end = "2027-02-03 11:00+01";
async function resourceAndUnit() {
  const r = await adminDb().query<{ resource_id: string; unit_id: string }>(
    "select r.id as resource_id, u.id as unit_id from ops.resources r, core.business_units u where r.key = 'thelma' and u.slug = 'coaching'",
  );
  const ids = r.rows[0]!;
  await adminDb().query(`insert into ops.availability_rules(resource_id, weekday, local_start, local_end)
    values ($1, 3, '09:00', '17:00'), ($1, 4, '09:00', '17:00')
    on conflict (resource_id, weekday, local_start, local_end) do nothing`, [ids.resource_id]);
  return ids;
}
async function hold(resourceId: string, unitId: string, from = start, to = end) {
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "select ops.fn_hold_reservation($1, $2, 'coaching', $3, $4, 0, 0, 15, $5) as id",
      [resourceId, unitId, from, to, randomUUID()],
    );
    return rows[0]!.id;
  });
}

describe("shared calendar capacity before booking UI", () => {
  it("gives exactly one of two clients the same 10:00 hold and suggests another time", async () => {
    const { resource_id, unit_id } = await resourceAndUnit();
    const result = await Promise.allSettled([hold(resource_id, unit_id), hold(resource_id, unit_id)]);
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const denied = result.find((r) => r.status === "rejected");
    expect(denied).toMatchObject({ status: "rejected", reason: { code: "BOOKING_SLOT_UNAVAILABLE" } });
    const suggestions = await adminDb().query<{ slot_start: Date }>(
      "select slot_start from ops.fn_nearest_open_slots($1, $2, $3, 60, 2)", [resource_id, start, unit_id],
    );
    expect(suggestions.rows).toHaveLength(2);
    expect(suggestions.rows.every((s) => new Date(s.slot_start).getTime() !== new Date(start).getTime())).toBe(true);
  });

  it("never commits overlapping active intervals among 20 concurrent holds", async () => {
    const { resource_id, unit_id } = await resourceAndUnit();
    const attempts = Array.from({ length: 20 }, (_, i) => {
      const minute = 10 + (i % 10) * 5;
      const from = `2027-02-04 10:${String(minute).padStart(2, "0")}+01`;
      const to = `2027-02-04 11:${String(minute).padStart(2, "0")}+01`;
      return hold(resource_id, unit_id, from, to);
    });
    const result = await Promise.allSettled(attempts);
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const overlaps = await adminDb().query<{ n: string }>(
      `select count(*)::text as n from ops.resource_reservations a
       join ops.resource_reservations b on a.id < b.id and a.resource_id = b.resource_id
       and a.protected_during && b.protected_during
       where a.status in ('held','confirmed') and b.status in ('held','confirmed')`,
    );
    expect(overlaps.rows[0]!.n).toBe("0");
  });

  it("keeps proposed buffers inside Lagos availability and away from existing holds", async () => {
    const { resource_id, unit_id } = await resourceAndUnit();
    await hold(resource_id, unit_id, "2027-02-03 14:00+01", "2027-02-03 15:00+01");
    const { rows } = await adminDb().query<{ slot_start: Date }>(
      "select slot_start from ops.fn_nearest_open_slots($1, '2027-02-03 13:30+01', $2, 60, 1, 30, 30, 0)",
      [resource_id, unit_id],
    );
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0]!.slot_start).toISOString()).toBe("2027-02-03T14:30:00.000Z");
  });

  it("applies minimum notice to generated slots", async () => {
    const { resource_id, unit_id } = await resourceAndUnit();
    const { rows } = await adminDb().query<{ slot_start: Date }>(
      "select slot_start from ops.fn_nearest_open_slots($1, now(), $2, 60, 1, 0, 0, 120)",
      [resource_id, unit_id],
    );
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0]!.slot_start).getTime()).toBeGreaterThanOrEqual(Date.now() + 119 * 60_000);
  });

  it("expires due holds through the transition and frees their slot", async () => {
    const { resource_id, unit_id } = await resourceAndUnit();
    const id = await hold(resource_id, unit_id, "2027-02-04 14:00+01", "2027-02-04 15:00+01");
    await adminDb().query("update ops.resource_reservations set expires_at = now() - interval '1 minute' where id = $1", [id]);
    const expired = await withTx({ kind: "service" }, async (tx) =>
      tx.query<{ n: number }>("select ops.fn_expire_due_reservations(100) as n"),
    );
    expect(expired.rows[0]!.n).toBeGreaterThanOrEqual(1);
    const { rows } = await adminDb().query<{ status: string; history: string }>(
      `select r.status::text, (select h.to_status::text from ops.reservation_status_history h
        where h.reservation_id = r.id order by h.created_at desc limit 1) as history
       from ops.resource_reservations r where r.id = $1`, [id],
    );
    expect(rows[0]).toMatchObject({ status: "expired", history: "expired" });
    await expect(hold(resource_id, unit_id, "2027-02-04 14:00+01", "2027-02-04 15:00+01")).resolves.toBeTruthy();
  });
});
