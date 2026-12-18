import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { issuePayLink, submitTransfer } from "@/domain/fin/bank-transfers";
import { getNotificationSettings, listInbox, openNotification, removeSubscriptionByEndpoint, savePreferences, saveSubscription, setPushPreference, unreadCount } from "@/domain/ntf/inbox";
import { runDigest, runNotificationWorker } from "@/domain/ntf/worker";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import type { PushMessage, PushOutcome } from "@/lib/push";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, makeInvoice, userActor } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";
const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal2") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const endpoint = () => `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;
const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };

/** A push service that records messages and answers per endpoint. */
function fakePush(answer: (m: PushMessage) => PushOutcome = () => ({ kind: "accepted" })) {
  const sent: PushMessage[] = [];
  return { sent, send: vi.fn(async (m: PushMessage) => (sent.push(m), answer(m))) };
}

/** Drain the shared queue (other suites leave events behind). */
async function drain(push: ReturnType<typeof fakePush>, alert = vi.fn(async () => {})) {
  for (let i = 0; i < 20; i++) {
    const r = await runNotificationWorker({ sendPush: push.send, alert }, { eventLimit: 500, pushLimit: 500 });
    if (r.routed === 0 && r.failedEvents === 0 && r.sent + r.retried + r.revoked + r.dead === 0) return;
  }
}

async function transferFor(owner: UserActor, name = "Ada Private") {
  const inv = await makeInvoice(6_000_000n, { email: `${randomUUID().slice(0, 8)}@example.test` });
  const { rows } = await adminDb().query<{ number: string }>("select number from fin.invoices where id = $1", [inv.invoiceId]);
  const url = new URL(await issuePayLink(owner, rows[0]!.number, origin));
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(100).fill(1)]);
  return submitTransfer(
    { number: rows[0]!.number, token: url.searchParams.get("t")!, file: jpg, claimedKobo: 6_000_000n, paidOn: null, payerName: name, idempotencyKey: randomUUID() },
    { store: memoryStore(), sendEmail: async () => {}, origin },
  );
}

describe("notifications (NTF-001..012)", () => {
  // Other suites leave events in the shared queue; route them first so each test only sees its own alerts.
  beforeEach(async () => drain(fakePush()));

  it("receipt upload → finance phone gets a push with no name or amount → inbox shows sent → opening records it", async () => {
    const owner = actorOf(await createUser("owner"));
    const fin = actorOf(await createUser("finance_officer", "crystal-clean"));
    await savePreferences(fin, { quietStart: "00:00", quietEnd: "00:00", highInQuiet: false, digest: true });
    const ep = endpoint();
    await saveSubscription(fin, { endpoint: ep, ...keys, label: "Android, Chrome" });

    const push = fakePush();
    const r = await transferFor(owner);
    await drain(push);

    const mine = push.sent.filter((m) => m.endpoint === ep);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.payload.title).toBe("Transfer receipt to check. Crystal Clean.");
    expect(mine[0]!.payload.body).toBe(`Confirm ${r.reference} against your bank.`);
    expect(JSON.stringify(mine[0]!.payload)).not.toMatch(/Ada|₦|60,000|@/);
    expect(mine[0]!.payload.url).toMatch(/^\/admin\/inbox\/[0-9a-f-]{36}$/);
    expect(mine[0]!.urgency).toBe("high");

    const inbox = await listInbox(fin);
    const item = inbox.items.find((i) => i.body.includes(r.reference))!;
    expect(item).toMatchObject({ priority: "high", push: "sent", readAt: null, unitName: "Crystal Clean" });
    expect(await unreadCount(fin)).toBeGreaterThanOrEqual(1);

    const link = await openNotification(fin, mine[0]!.payload.url.split("/").pop()!);
    expect(link).toMatch(/^\/admin\/finance\/transfers\/[0-9a-f-]{36}$/);
    expect((await listInbox(fin)).items.find((i) => i.id === item.id)?.openedAt).toBeInstanceOf(Date);
    expect(await openNotification(owner, item.id)).toBeNull();
  });

  it("a device the push service no longer knows is removed; a failure retries in 30 seconds", async () => {
    const owner = actorOf(await createUser("owner"));
    const fin = actorOf(await createUser("finance_officer", "crystal-clean"));
    await savePreferences(fin, { quietStart: "00:00", quietEnd: "00:00", highInQuiet: false, digest: true });
    const gone = endpoint();
    const flaky = endpoint();
    await saveSubscription(fin, { endpoint: gone, ...keys, label: "Old phone" });
    await saveSubscription(fin, { endpoint: flaky, ...keys, label: "New phone" });

    const push = fakePush((m) => (m.endpoint === gone ? { kind: "gone", detail: "410" } : m.endpoint === flaky ? { kind: "error", detail: "HTTP 503" } : { kind: "accepted" }));
    await transferFor(owner);
    await drain(push);

    const devices = (await getNotificationSettings(fin)).devices.map((d) => d.label);
    expect(devices).toEqual(["New phone"]);
    const { rows } = await adminDb().query<{ status: string; attempts: number; wait: number }>(
      `select d.status, d.attempts, extract(epoch from d.next_attempt_at - now())::int as wait
       from ntf.deliveries d join ntf.push_subscriptions s on s.id = d.subscription_id where s.endpoint = $1`, [flaky]);
    expect(rows[0]).toMatchObject({ status: "queued", attempts: 1 });
    expect(rows[0]!.wait).toBeGreaterThan(20);
    expect(rows[0]!.wait).toBeLessThanOrEqual(30);
    expect(await removeSubscriptionByEndpoint(fin, flaky)).toBe(true);
  });

  it("preferences: Inbox only keeps a kind off the phone; quiet hours hold it for the 7 AM digest", async () => {
    const owner = actorOf(await createUser("owner"));
    const fin = actorOf(await createUser("finance_officer", "crystal-clean"));
    const ep = endpoint();
    await saveSubscription(fin, { endpoint: ep, ...keys, label: null });

    // Inbox only for payments.
    await savePreferences(fin, { quietStart: "00:00", quietEnd: "00:00", highInQuiet: false, digest: true });
    await setPushPreference(fin, { unitId: null, category: "payment", enabled: false });
    const push = fakePush();
    await transferFor(owner);
    await drain(push);
    expect(push.sent.filter((m) => m.endpoint === ep)).toHaveLength(0);
    expect((await listInbox(fin)).items[0]?.push).toBe("inbox");

    // Quiet all day, High held too: nothing sent, held for the digest.
    await setPushPreference(fin, { unitId: null, category: "payment", enabled: null });
    await savePreferences(fin, { quietStart: "00:00", quietEnd: "23:59", highInQuiet: true, digest: true });
    const r = await transferFor(owner);
    await drain(push);
    expect(push.sent.filter((m) => m.endpoint === ep)).toHaveLength(0);
    expect((await listInbox(fin)).items.find((i) => i.body.includes(r.reference))?.push).toBe("held");

    const lagosHour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Africa/Lagos" }).format(new Date()));
    const at = lagosHour >= 7 ? new Date() : new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" })}T07:30:00+01:00`);
    const emails: EmailMessage[] = [];
    await runDigest({ sendEmail: async (m) => void emails.push(m), origin, at });
    const digest = emails.find((m) => m.to === fin.email);
    expect(digest?.subject).toMatch(/^Your morning update: \d+ items?$/);
    expect(digest?.text).toContain("Crystal Clean\n- Transfer receipt to check. Crystal Clean.");
    expect(digest?.text).not.toMatch(/Ada|₦/);
    expect(digest?.text).toContain(`${origin}/admin/inbox`);

    // Only once a day.
    const again: EmailMessage[] = [];
    await runDigest({ sendEmail: async (m) => void again.push(m), origin, at });
    expect(again.some((m) => m.to === fin.email)).toBe(false);
    expect((await listInbox(fin)).items.find((i) => i.body.includes(r.reference))?.push).toBe("digest");
  });

  it("rejects bad quiet hours and unknown kinds", async () => {
    const fin = actorOf(await createUser("finance_officer", "crystal-clean"));
    await expect(savePreferences(fin, { quietStart: "25:00", quietEnd: "07:00", highInQuiet: false, digest: true })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(setPushPreference(fin, { unitId: null, category: "secrets", enabled: true })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
