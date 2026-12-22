import "server-only";
import { withTx } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import type { PushOutcome, SendPush } from "@/lib/push";

/**
 * PRD section 15 pipeline, server half. The database routes and plans (migration 1300); this file drains the
 * event queue into notifications, then hands queued pushes to the push service and records each result.
 */

export type WorkerDeps = {
  sendPush: SendPush | null;
  alert: (where: string, error: unknown, tags?: Record<string, string>) => Promise<void>;
};
export type WorkerResult = { routed: number; failedEvents: number; sent: number; retried: number; revoked: number; dead: number };

const SERVICE = { kind: "service" } as const;
const CONSUMER = "notification_router";

type Claimed = {
  delivery_id: string; notification_id: string; endpoint: string; p256dh: string; auth_secret: string;
  title: string; body: string; tag: string; priority: string; summary: boolean; expires_at: Date | null;
};

export async function runNotificationWorker(deps: WorkerDeps, opts: { eventLimit?: number; pushLimit?: number } = {}): Promise<WorkerResult> {
  const result: WorkerResult = { routed: 0, failedEvents: 0, sent: 0, retried: 0, revoked: 0, dead: 0 };

  // 1. Router: committed events become notifications. One transaction per event, so one bad event never blocks the rest.
  const events = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ event_id: string; type: string }>("select event_id, type from core.fn_claim_events($1, $2)", [CONSUMER, opts.eventLimit ?? 50])).rows,
  );
  for (const e of events) {
    try {
      await withTx(SERVICE, async (tx) => {
        await tx.query("select ntf.fn_route_event($1)", [e.event_id]);
        await tx.query("select core.fn_complete_event($1, $2)", [CONSUMER, e.event_id]);
      });
      result.routed++;
    } catch (error) {
      result.failedEvents++;
      const status = await withTx(SERVICE, async (tx) =>
        (await tx.query<{ s: string }>("select core.fn_fail_event($1, $2, $3) as s", [CONSUMER, e.event_id, error instanceof Error ? error.message : "error"])).rows[0]?.s,
      ).catch(() => "unknown");
      if (status === "dead") await deps.alert("notification_router", error, { event_type: e.type, event_id: e.event_id });
    }
  }

  // 2. Sender. Without VAPID keys, pushes stay queued and the inbox still works.
  if (!deps.sendPush) return result;
  const send = deps.sendPush;
  const claimed = await withTx(SERVICE, async (tx) =>
    (await tx.query<Claimed>("select * from ntf.fn_claim_deliveries($1)", [opts.pushLimit ?? 100])).rows,
  );
  const outcomes: [Claimed, PushOutcome][] = [];
  for (let i = 0; i < claimed.length; i += 10) {
    const batch = claimed.slice(i, i + 10);
    const done = await Promise.all(batch.map(async (d) => [d, await send(pushMessage(d)).catch((): PushOutcome => ({ kind: "error", detail: "send threw" }))] as [Claimed, PushOutcome]));
    outcomes.push(...done);
  }
  for (const [d, outcome] of outcomes) {
    const kind = outcome.kind;
    const status = await withTx(SERVICE, async (tx) =>
      (await tx.query<{ s: string }>("select ntf.fn_delivery_result($1, $2, $3) as s", [d.delivery_id, kind, kind === "accepted" ? null : outcome.detail])).rows[0]?.s,
    );
    if (status === "accepted") result.sent++;
    else if (status === "revoked") result.revoked++;
    else if (status === "dead") {
      result.dead++;
      await deps.alert("push_sender", new Error(`Push failed after retries: ${kind === "accepted" ? "" : outcome.detail}`), { delivery_id: d.delivery_id });
    } else result.retried++;
  }
  return result;
}

/** NTF-003/004: text comes from rules (no names or amounts), a tag so repeats collapse, and an admin deep link. */
export function pushMessage(d: Pick<Claimed, "notification_id" | "endpoint" | "p256dh" | "auth_secret" | "title" | "body" | "tag" | "priority" | "summary" | "expires_at">, now = Date.now()) {
  const category = d.tag.split(":")[0] ?? "updates";
  const ttl = d.expires_at ? Math.max(60, Math.floor((d.expires_at.getTime() - now) / 1000)) : 24 * 60 * 60;
  return {
    endpoint: d.endpoint,
    p256dh: d.p256dh,
    auth: d.auth_secret,
    payload: d.summary
      ? { title: "Several new updates", body: "Open your inbox to see them.", tag: `${category}:summary`, url: "/admin/inbox" }
      : { title: d.title, body: d.body, tag: d.tag, url: `/admin/inbox/${d.notification_id}` },
    ttlSeconds: Math.min(ttl, 4 * 7 * 24 * 60 * 60),
    urgency: d.priority === "critical" || d.priority === "high" ? ("high" as const) : ("normal" as const),
  };
}

/** NTF-006: one email at 7 AM with what was held overnight and the low-priority items, grouped by business. */
export async function runDigest(deps: { sendEmail: SendEmail; origin: string; at?: Date }): Promise<{ sent: number; failed: number }> {
  const at = deps.at ?? new Date();
  const people = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ user_id: string; email: string }>("select * from ntf.fn_digest_candidates($1)", [at])).rows,
  );
  let sent = 0;
  let failed = 0;
  for (const p of people) {
    try {
      // The email goes inside the transaction: if it fails, the digest is not marked sent and runs again.
      await withTx(SERVICE, async (tx) => {
        const { rows } = await tx.query<{ unit_name: string; title: string; deep_link: string }>("select * from ntf.fn_take_digest($1, $2)", [p.user_id, at]);
        if (rows.length === 0) return;
        await deps.sendEmail({ to: p.email, subject: `Your morning update: ${rows.length} ${rows.length === 1 ? "item" : "items"}`, text: digestText(rows, deps.origin) });
      });
      sent++;
    } catch {
      failed++;
    }
  }
  return { sent, failed };
}

export function digestText(rows: { unit_name: string; title: string; deep_link: string }[], origin: string): string {
  const byUnit = new Map<string, string[]>();
  for (const r of rows) byUnit.set(r.unit_name, [...(byUnit.get(r.unit_name) ?? []), r.title]);
  const sections = [...byUnit].map(([unit, titles]) => `${unit}\n${titles.map((t) => `- ${t}`).join("\n")}`);
  return `Good morning. Here is what came in while notifications were quiet.\n\n${sections.join("\n\n")}\n\nOpen your inbox: ${origin}/admin/inbox\n\nChange quiet hours in Settings, Notifications.`;
}
