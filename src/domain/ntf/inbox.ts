import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";

/** NTF-009, NTF-010: the person's own inbox, devices and preferences. RLS limits every read to their own rows. */

export type Priority = "critical" | "high" | "normal" | "low";
export const PRIORITIES: Priority[] = ["critical", "high", "normal", "low"];
/** Accepted by the push service is not the same as seen (NTF-009), so the words never say "seen". */
export type PushState = "sent" | "sending" | "held" | "digest" | "summary" | "collapsed" | "inbox" | "failed" | "no_device";

export type InboxItem = {
  id: string;
  title: string;
  body: string;
  unitName: string | null;
  priority: Priority;
  category: string;
  createdAt: Date;
  readAt: Date | null;
  openedAt: Date | null;
  push: PushState;
};
export type InboxFilters = { unit?: string; priority?: Priority; unread?: boolean; cursor?: string };
export type InboxPage = { items: InboxItem[]; nextCursor: string | null; units: { id: string; name: string }[]; unread: number };

const PAGE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function pushState(plan: string, statuses: string[]): PushState {
  if (plan === "none") return "inbox";
  if (plan === "collapsed") return "collapsed";
  if (statuses.length === 0) return "no_device";
  if (statuses.includes("accepted")) return plan === "summary" ? "summary" : "sent";
  if (statuses.includes("digested")) return "digest";
  if (plan === "held" || statuses.includes("held")) return "held";
  if (statuses.some((s) => s === "queued" || s === "sending")) return "sending";
  return "failed";
}

/** Cursor: created_at and id of the last item, so new alerts never shift a page. */
export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
}
export function decodeCursor(cursor: string | undefined): { at: string; id: string } | null {
  if (!cursor) return null;
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  if (!at || !id || !UUID.test(id) || Number.isNaN(Date.parse(at))) return null;
  return { at, id };
}

export async function listInbox(actor: UserActor, f: InboxFilters = {}): Promise<InboxPage> {
  const cursor = decodeCursor(f.cursor);
  const unit = f.unit && UUID.test(f.unit) ? f.unit : null;
  const priority = f.priority && PRIORITIES.includes(f.priority) ? f.priority : null;
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{
      id: string; title: string; body: string; unit_name: string | null; priority: Priority; category: string;
      created_at: Date; read_at: Date | null; opened_at: Date | null; push: string; statuses: string[] | null;
    }>(
      `select n.id, n.title, n.body, b.name as unit_name, n.priority, n.category, n.created_at, n.read_at, n.opened_at, n.push,
              (select array_agg(d.status) from ntf.deliveries d where d.notification_id = n.id) as statuses
       from ntf.notifications n left join core.business_units b on b.id = n.business_unit_id
       where ($1::uuid is null or n.business_unit_id = $1) and ($2::text is null or n.priority = $2)
         and (not $3 or n.read_at is null)
         and ($4::timestamptz is null or (n.created_at, n.id) < ($4, $5::uuid))
       order by n.created_at desc, n.id desc
       limit ${PAGE + 1}`,
      [unit, priority, Boolean(f.unread), cursor?.at ?? null, cursor?.id ?? null],
    );
    const units = (await tx.query<{ id: string; name: string }>(
      `select distinct b.id, b.name from ntf.notifications n join core.business_units b on b.id = n.business_unit_id order by b.name`,
    )).rows;
    const unread = Number((await tx.query<{ c: string }>("select count(*) as c from ntf.notifications where read_at is null")).rows[0]?.c ?? 0);
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return {
      items: page.map((r) => ({
        id: r.id, title: r.title, body: r.body, unitName: r.unit_name, priority: r.priority, category: r.category,
        createdAt: r.created_at, readAt: r.read_at, openedAt: r.opened_at, push: pushState(r.push, r.statuses ?? []),
      })),
      nextCursor: rows.length > PAGE && last ? encodeCursor(last.created_at, last.id) : null,
      units,
      unread,
    };
  });
}

export async function unreadCount(actor: UserActor): Promise<number> {
  return withTx(actor, async (tx) => Number((await tx.query<{ c: string }>("select count(*) as c from ntf.notifications where read_at is null")).rows[0]?.c ?? 0));
}

/** Marks opened and read; returns the deep link, or null when it is not this person's. */
export async function openNotification(actor: UserActor, id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  return withTx(actor, async (tx) => (await tx.query<{ link: string | null }>("select ntf.fn_open($1) as link", [id])).rows[0]?.link ?? null);
}

export async function markAllRead(actor: UserActor): Promise<number> {
  return withTx(actor, async (tx) => (await tx.query<{ n: number }>("select ntf.fn_mark_read(null) as n")).rows[0]?.n ?? 0);
}

// ---------------------------------------------------------------- settings

export type Device = { id: string; label: string; createdAt: Date; lastSuccessAt: Date | null };
export type NotificationSettings = {
  quietStart: string;
  quietEnd: string;
  highInQuiet: boolean;
  digest: boolean;
  categories: { key: string; label: string; enabled: boolean | null }[];
  units: { id: string; name: string; enabled: boolean | null }[];
  devices: Device[];
};

export const CATEGORY_LABELS: Record<string, string> = {
  enquiry: "Enquiries",
  payment: "Payments",
  refund: "Refunds",
};

export async function getNotificationSettings(actor: UserActor): Promise<NotificationSettings> {
  return withTx(actor, async (tx) => {
    const pref = (await tx.query<{ quiet_start: string; quiet_end: string; high_in_quiet: boolean; digest: boolean }>(
      "select quiet_start::text, quiet_end::text, high_in_quiet, digest from ntf.preferences where user_id = auth.uid()",
    )).rows[0];
    const channel = (await tx.query<{ business_unit_id: string | null; category: string | null; enabled: boolean }>(
      "select business_unit_id, category, enabled from ntf.channel_preferences where user_id = auth.uid() and channel = 'push'",
    )).rows;
    const units = (await tx.query<{ id: string; name: string }>(
      "select id, name from core.business_units where status = 'active' and id in (select core.auth_units_with('crm.enquiry.read') union select core.auth_units_with('finance.read')) order by name",
    )).rows;
    const devices = (await tx.query<{ id: string; device_label: string | null; created_at: Date; last_success_at: Date | null }>(
      "select id, device_label, created_at, last_success_at from ntf.push_subscriptions where revoked_at is null order by created_at desc",
    )).rows;
    return {
      quietStart: (pref?.quiet_start ?? "22:00:00").slice(0, 5),
      quietEnd: (pref?.quiet_end ?? "07:00:00").slice(0, 5),
      highInQuiet: pref?.high_in_quiet ?? false,
      digest: pref?.digest ?? true,
      categories: Object.entries(CATEGORY_LABELS).map(([key, label]) => ({
        key, label, enabled: channel.find((c) => c.business_unit_id === null && c.category === key)?.enabled ?? null,
      })),
      units: units.map((u) => ({ ...u, enabled: channel.find((c) => c.business_unit_id === u.id && c.category === null)?.enabled ?? null })),
      devices: devices.map((d) => ({ id: d.id, label: d.device_label ?? "Device", createdAt: d.created_at, lastSuccessAt: d.last_success_at })),
    };
  });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function savePreferences(actor: UserActor, p: { quietStart: string; quietEnd: string; highInQuiet: boolean; digest: boolean }): Promise<void> {
  if (!TIME.test(p.quietStart) || !TIME.test(p.quietEnd)) throw new DomainError("VALIDATION_FAILED", "Enter times like 22:00.", { quietStart: "Check the time." });
  await withTx(actor, (tx) => tx.query("select ntf.fn_save_preferences($1, $2, $3, $4)", [p.quietStart, p.quietEnd, p.highInQuiet, p.digest]));
}

/** enabled null resets to the default for that priority. */
export async function setPushPreference(actor: UserActor, p: { unitId: string | null; category: string | null; enabled: boolean | null }): Promise<void> {
  if (p.unitId && !UUID.test(p.unitId)) throw new DomainError("VALIDATION_FAILED", "Choose a business.");
  if (p.category && !(p.category in CATEGORY_LABELS)) throw new DomainError("VALIDATION_FAILED", "Choose a kind of alert.");
  await withTx(actor, (tx) => tx.query("select ntf.fn_set_push_preference($1, $2, $3)", [p.unitId, p.category, p.enabled]));
}

export async function saveSubscription(actor: UserActor, s: { endpoint: string; p256dh: string; auth: string; label: string | null }): Promise<string> {
  return withTx(actor, async (tx) =>
    (await tx.query<{ id: string }>("select ntf.fn_save_push_subscription($1, $2, $3, $4) as id", [s.endpoint, s.p256dh, s.auth, s.label])).rows[0]!.id,
  );
}

export async function removeSubscription(actor: UserActor, id: string, reason: "removed" | "signed_out" = "removed"): Promise<boolean> {
  if (!UUID.test(id)) return false;
  return withTx(actor, async (tx) => (await tx.query<{ ok: boolean }>("select ntf.fn_remove_push_subscription($1, $2) as ok", [id, reason])).rows[0]?.ok ?? false);
}

/** "Turn off" on the device itself: the browser knows its endpoint, the person may only remove their own. */
export async function removeSubscriptionByEndpoint(actor: UserActor, endpoint: string): Promise<boolean> {
  return withTx(actor, async (tx) => (await tx.query<{ ok: boolean }>("select ntf.fn_remove_push_endpoint($1) as ok", [endpoint])).rows[0]?.ok ?? false);
}

// ---------------------------------------------------------------- customer inbox (FND-ID-01)

export type CustomerInbox = { items: InboxItem[]; nextCursor: string | null; unread: number };

/** Only customer-audience alerts: a staff member who is also a customer never sees work alerts here. */
export async function listCustomerInbox(actor: UserActor, cursor?: string): Promise<CustomerInbox> {
  const c = decodeCursor(cursor);
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string; title: string; body: string; unit_name: string | null; priority: Priority; category: string; created_at: Date; read_at: Date | null; opened_at: Date | null }>(
      `select n.id, n.title, n.body, b.name as unit_name, n.priority, n.category, n.created_at, n.read_at, n.opened_at
       from ntf.notifications n left join core.business_units b on b.id = n.business_unit_id
       where n.audience = 'customer' and ($1::timestamptz is null or (n.created_at, n.id) < ($1, $2::uuid))
       order by n.created_at desc, n.id desc limit ${PAGE + 1}`,
      [c?.at ?? null, c?.id ?? null],
    );
    const unread = Number((await tx.query<{ c: string }>("select count(*) as c from ntf.notifications where audience = 'customer' and read_at is null")).rows[0]?.c ?? 0);
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return {
      items: page.map((r) => ({
        id: r.id, title: r.title, body: r.body, unitName: r.unit_name, priority: r.priority, category: r.category,
        createdAt: r.created_at, readAt: r.read_at, openedAt: r.opened_at, push: "inbox" as const,
      })),
      nextCursor: rows.length > PAGE && last ? encodeCursor(last.created_at, last.id) : null,
      unread,
    };
  });
}

export async function customerUnreadCount(actor: UserActor): Promise<number> {
  return withTx(actor, async (tx) => Number((await tx.query<{ c: string }>("select count(*) as c from ntf.notifications where audience = 'customer' and read_at is null")).rows[0]?.c ?? 0));
}

export async function markCustomerInboxRead(actor: UserActor): Promise<number> {
  return withTx(actor, async (tx) => {
    const ids = (await tx.query<{ id: string }>("select id from ntf.notifications where audience = 'customer' and read_at is null")).rows.map((r) => r.id);
    if (ids.length === 0) return 0;
    return (await tx.query<{ n: number }>("select ntf.fn_mark_read($1::uuid[]) as n", [ids])).rows[0]?.n ?? 0;
  });
}
