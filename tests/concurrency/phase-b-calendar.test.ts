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
  return r.rows[0]!;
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
});
