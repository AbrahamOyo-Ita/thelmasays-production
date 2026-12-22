import { afterAll, describe, expect, it } from "vitest";
import { getReport } from "@/domain/rpt/reports";
import type { UserActor } from "@/lib/auth/actor";
import { closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);
const actorOf = (u: { id: string; email: string }, aal: "aal1" | "aal2" = "aal1"): UserActor => ({ ...(userActor(u, aal) as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });

describe("reports (D-044)", () => {
  it("the owner sees every tile with its basis; an events manager sees no money", async () => {
    const owner = await getReport(actorOf(await createUser("owner"), "aal2"), { period: "month" });
    expect(owner.tiles.map((t) => t.key)).toEqual(["net_collections", "outstanding_receivables", "confirmed_bookings", "pending_over_sla",
      "median_first_response", "booking_conversion", "tickets_sold", "checked_in", "applications_received"]);
    expect(owner.tiles.every((t) => t.visible)).toBe(true);
    expect(owner.trend.months).toHaveLength(12);
    expect(owner.byUnit.map((b) => b.key)).toEqual(["net_collections", "confirmed_bookings"]);

    const em = await getReport(actorOf(await createUser("events_manager", "conference")), {});
    const visible = em.tiles.filter((t) => t.visible).map((t) => t.key);
    expect(visible).not.toContain("net_collections");
    expect(visible).toContain("tickets_sold");
    expect(em.tiles.find((t) => t.key === "net_collections")?.value).toBeNull();
    expect(em.trend.series.map((s) => s.key)).toEqual(["confirmed_bookings"]);
    expect(em.units.map((u) => u.name)).toEqual(["HerHaven Conference"]);
  });
});
