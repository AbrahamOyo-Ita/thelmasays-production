import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { registerForCohort } from "@/domain/ops/training";
import { adminDb, closeAdmin } from "../integration/helpers";

afterAll(closeAdmin);

/** TRN-002, non-negotiable 8: 20 people race for 5 seats. Exactly 5 hold a seat, 15 wait, nobody is oversold. */
describe("cohort capacity under load", () => {
  it("never oversells", async () => {
    const db = adminDb();
    const unit = (await db.query<{ id: string }>("select id from core.business_units where slug = 'training'")).rows[0]!.id;
    const slug = `load-${randomUUID().slice(0, 8)}`;
    const prog = (await db.query<{ id: string }>("insert into ops.programmes (business_unit_id, slug, title, status) values ($1, $2, 'Load test', 'published') returning id", [unit, slug])).rows[0]!.id;
    const cohort = (await db.query<{ id: string }>(
      "insert into ops.cohorts (programme_id, business_unit_id, name, starts_on, ends_on, capacity, fee_kobo, status) values ($1, $2, 'Race', current_date + 30, current_date + 31, 5, 1000000, 'open') returning id",
      [prog, unit])).rows[0]!.id;
    const deps = { sendEmail: async () => {}, origin: "https://x.test" };
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) =>
      registerForCohort({ cohortId: cohort, fullName: `Racer ${i}`, email: `racer${i}-${slug}@example.test`, phone: null, idempotencyKey: randomUUID() }, deps)));
    expect(results.filter((r) => r.status === "rejected")).toEqual([]);
    const statuses = results.map((r) => (r as PromiseFulfilledResult<{ status: string }>).value.status);
    expect(statuses.filter((s) => s === "held")).toHaveLength(5);
    expect(statuses.filter((s) => s === "waitlisted")).toHaveLength(15);
    expect((await db.query<{ n: number }>("select ops.seats_taken($1) as n", [cohort])).rows[0]!.n).toBe(5);
    expect((await db.query<{ n: string }>("select count(*) as n from ops.registrations where cohort_id = $1 and invoice_id is not null", [cohort])).rows[0]!.n).toBe("5");
  });
});
