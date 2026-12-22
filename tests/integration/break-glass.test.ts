import { afterAll, describe, expect, it, vi } from "vitest";
import { endBreakGlass, getBreakGlass, openBreakGlass } from "@/domain/core/break-glass";
import { runNotificationWorker } from "@/domain/ntf/worker";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";
import type { PushMessage } from "@/lib/push";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }, aal: "aal1" | "aal2" = "aal2"): UserActor => ({ ...(userActor(u, aal) as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const can = (a: UserActor, key: string, unit: string) =>
  withTx(a, async (tx) => (await tx.query<{ ok: boolean }>("select core.auth_has_permission($1, $2) as ok", [key, unit])).rows[0]!.ok);

describe("break-glass access (FND-AUTH-06)", () => {
  it("opens 1 hour of manager access with a reason, alerts the owner at Critical, and ends on request", async () => {
    const owner = await createUser("owner", undefined, "Owner");
    await adminDb().query(
      "insert into ntf.push_subscriptions (user_id, endpoint, p256dh, auth_secret) values ($1, $2, $3, $4)",
      [owner.id, `https://fcm.googleapis.com/fcm/send/${owner.id}`, "B".repeat(87), "a".repeat(22)],
    );
    const tech = actorOf(await createUser("tech_admin", undefined, "Tech Person"));
    const coaching = (await adminDb().query<{ id: string }>("select id from core.business_units where slug = 'coaching'")).rows[0]!.id;

    const view = await getBreakGlass(tech);
    expect(view.canOpen).toBe(true);
    expect(view.units.map((u) => u.id)).toContain(coaching);
    expect(await can(tech, "crm.enquiry.read", coaching)).toBe(false);

    await expect(openBreakGlass(actorOf({ id: tech.userId, email: tech.email! }, "aal1"), coaching, "Customer waiting for a reply")).rejects.toMatchObject({ code: "FORBIDDEN" });
    const id = await openBreakGlass(tech, coaching, "Customer waiting for a reply");
    expect(await can(tech, "crm.enquiry.read", coaching)).toBe(true);
    expect(await can(tech, "finance.read", coaching)).toBe(false);
    await expect(openBreakGlass(tech, coaching, "Another hour, same thing")).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    const sent: PushMessage[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await runNotificationWorker({ sendPush: vi.fn(async (m: PushMessage) => (sent.push(m), { kind: "accepted" as const })), alert: vi.fn(async () => {}) }, { eventLimit: 500, pushLimit: 500 });
      if (r.routed === 0 && r.failedEvents === 0) break;
    }
    const alert = (await adminDb().query<{ priority: string; title: string; push: string }>(
      "select n.priority, n.title, n.push from ntf.notifications n join core.domain_events e on e.id = n.event_id where e.aggregate_id = $1 and n.recipient_id = $2", [id, owner.id],
    )).rows[0];
    expect(alert).toMatchObject({ priority: "critical", title: "Emergency access opened. Coaching.", push: "send" });
    expect(sent.some((m) => m.payload.title === "Emergency access opened. Coaching." && !JSON.stringify(m).includes("Tech Person"))).toBe(true);

    const ownerView = await getBreakGlass(actorOf(owner));
    expect(ownerView.grants.find((g) => g.id === id)).toMatchObject({ active: true, reason: "Customer waiting for a reply", unitName: "Coaching" });
    await endBreakGlass(tech, id);
    expect(await can(tech, "crm.enquiry.read", coaching)).toBe(false);
  });
});
