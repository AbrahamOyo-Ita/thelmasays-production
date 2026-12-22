import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { reserveTickets } from "@/domain/evt/tickets";
import { adminDb, closeAdmin } from "../integration/helpers";

afterAll(closeAdmin);

/** EVT-003, non-negotiable 8: 50 buyers race for the last 10 tickets. Exactly 10 get one, 40 are told it sold out, nothing is oversold. */
describe("ticket stock under load", () => {
  it("never oversells the last 10 tickets", async () => {
    const db = adminDb();
    const unit = (await db.query<{ id: string }>("select id from core.business_units where slug = 'conference'")).rows[0]!.id;
    const slug = `race-${randomUUID().slice(0, 8)}`;
    const ev = (await db.query<{ id: string }>(
      `insert into evt.events (business_unit_id, slug, name, starts_at, ends_at, capacity, status)
       values ($1, $2, 'Race Summit', now() + interval '20 days', now() + interval '20 days 6 hours', 500, 'published') returning id`, [unit, slug])).rows[0]!.id;
    const tt = (await db.query<{ id: string }>(
      "insert into evt.ticket_types (event_id, business_unit_id, name, price_kobo, quantity, per_order_limit) values ($1, $2, 'Standard', 2500000, 10, 2) returning id",
      [ev, unit])).rows[0]!.id;
    const deps = { sendEmail: async () => {}, origin: "https://x.test" };
    const results = await Promise.allSettled(Array.from({ length: 50 }, (_, i) =>
      reserveTickets({ eventId: ev, buyerName: `Buyer ${i}`, email: `buyer${i}-${slug}@example.test`, phone: null, accessCode: null, promoCode: null,
        items: [{ ticketTypeId: tt, attendees: [{ name: `Buyer ${i}`, email: null }] }], idempotencyKey: randomUUID() }, deps)));
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(10);
    expect(failed).toHaveLength(40);
    expect(new Set(failed.map((f) => (f.reason as { code?: string }).code))).toEqual(new Set(["INVENTORY_EXHAUSTED"]));
    expect((await db.query<{ n: number }>("select evt.sold($1) as n", [tt])).rows[0]!.n).toBe(10);
    expect((await db.query<{ n: string }>("select count(*) as n from evt.orders where event_id = $1 and invoice_id is not null", [ev])).rows[0]!.n).toBe("10");
  });
});
