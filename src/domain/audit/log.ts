import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";

/** FND-AUD-03: the owner filters the audit log. RLS (audit.read) decides who sees anything at all. */

export type AuditFilters = { actor?: string; unit?: string; action?: string; from?: string; to?: string; cursor?: string };
export type AuditRow = {
  id: string; occurredAt: Date; actorType: string; actorName: string | null; action: string; unitName: string | null;
  targetType: string | null; targetId: string | null; metadata: Record<string, unknown>;
};
export type AuditPage = {
  allowed: boolean; rows: AuditRow[]; nextCursor: string | null;
  actors: { id: string; name: string }[]; units: { id: string; name: string }[]; actions: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ACTION = /^[a-z_]+(\.[a-z_]+)*$/;
const PAGE = 50;

export function auditCursor(at: Date, id: string) {
  return Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");
}
function readCursor(c?: string) {
  if (!c) return null;
  const [at, id] = Buffer.from(c, "base64url").toString().split("|");
  return at && id && UUID.test(id) && !Number.isNaN(Date.parse(at)) ? { at, id } : null;
}

/** Clean filters: anything malformed is dropped rather than passed to SQL. Dates are Lagos calendar days. */
export function cleanAuditFilters(f: AuditFilters) {
  return {
    actor: f.actor && UUID.test(f.actor) ? f.actor : null,
    unit: f.unit && UUID.test(f.unit) ? f.unit : null,
    action: f.action && ACTION.test(f.action) ? f.action : null,
    from: f.from && DAY.test(f.from) ? `${f.from}T00:00:00+01:00` : null,
    to: f.to && DAY.test(f.to) ? `${f.to}T23:59:59.999+01:00` : null,
    cursor: readCursor(f.cursor),
  };
}

export async function listAudit(actor: UserActor, f: AuditFilters): Promise<AuditPage> {
  const c = cleanAuditFilters(f);
  return withTx(actor, async (tx) => {
    const allowed = (await tx.query<{ ok: boolean }>("select core.auth_has_permission('audit.read') as ok")).rows[0]?.ok ?? false;
    if (!allowed) return { allowed, rows: [], nextCursor: null, actors: [], units: [], actions: [] };
    const { rows } = await tx.query<{
      id: string; occurred_at: Date; actor_type: string; actor_name: string | null; action: string; unit_name: string | null;
      target_type: string | null; target_id: string | null; metadata: Record<string, unknown>;
    }>(
      `select l.id, l.occurred_at, l.actor_type, p.full_name as actor_name, l.action, u.name as unit_name, l.target_type, l.target_id, l.metadata
       from audit.log l
       left join core.profiles p on p.id = l.actor_id
       left join core.business_units u on u.id = l.business_unit_id
       where ($1::uuid is null or l.actor_id = $1) and ($2::uuid is null or l.business_unit_id = $2)
         and ($3::text is null or l.action = $3 or l.action like $3 || '.%')
         and ($4::timestamptz is null or l.occurred_at >= $4) and ($5::timestamptz is null or l.occurred_at <= $5)
         and ($6::timestamptz is null or (l.occurred_at, l.id) < ($6, $7::uuid))
       order by l.occurred_at desc, l.id desc
       limit ${PAGE + 1}`,
      [c.actor, c.unit, c.action, c.from, c.to, c.cursor?.at ?? null, c.cursor?.id ?? null],
    );
    const actors = (await tx.query<{ id: string; name: string }>(
      `select distinct m.user_id as id, coalesce(p.full_name, 'Team member') as name
       from core.staff_memberships m left join core.profiles p on p.id = m.user_id order by 2`)).rows;
    const units = (await tx.query<{ id: string; name: string }>("select id, name from core.business_units order by name")).rows;
    const actions = (await tx.query<{ a: string }>("select distinct split_part(action, '.', 1) as a from audit.log order by 1")).rows.map((r) => r.a);
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return {
      allowed,
      rows: page.map((r) => ({
        id: r.id, occurredAt: r.occurred_at, actorType: r.actor_type, actorName: r.actor_name, action: r.action, unitName: r.unit_name,
        targetType: r.target_type, targetId: r.target_id, metadata: r.metadata,
      })),
      nextCursor: rows.length > PAGE && last ? auditCursor(last.occurred_at, last.id) : null,
      actors, units, actions,
    };
  });
}

/** "bank_transfer.approved" → "Bank transfer approved". */
export function actionLabel(action: string): string {
  const s = action.replaceAll(".", " ").replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Metadata holds IDs, codes and amounts only (FND-AUD-01). Show it compactly; money keys as naira. */
export function metadataSummary(m: Record<string, unknown>): string {
  return Object.entries(m)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
    .slice(0, 4)
    .map(([k, v]) => `${k.replaceAll("_", " ")}: ${k.endsWith("_kobo") && /^\d+$/.test(String(v)) ? `₦${(Number(v) / 100).toLocaleString("en-NG")}` : String(v)}`)
    .join(" · ");
}
