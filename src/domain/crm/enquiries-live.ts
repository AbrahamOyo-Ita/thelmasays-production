import "server-only";
import { withTx, type Actor, type Tx } from "@/lib/db/server";
import { isEnquiryStatus, OPEN_STATUSES, ENQUIRY_STATUSES } from "./enquiry-status";
import {
  decodeCursor,
  encodeCursor,
  PAGE_SIZE,
  type EnquiryDetail,
  type EnquiryFilters,
  type EnquiryPage,
  type EnquiryRepo,
  type EnquiryRow,
  type TimelineItem,
} from "./enquiry-types";

type InboxRow = {
  id: string;
  reference: string;
  business_unit_id: string;
  unit_slug: string;
  unit_name: string;
  service_key: string;
  source: string;
  status: string;
  owner_id: string | null;
  due_at: Date;
  first_response_at: Date | null;
  created_at: Date;
  customer_name: string;
  overdue: boolean;
};

const ATTRIBUTION: [string, string][] = [
  ["utm_source", "Source"],
  ["utm_medium", "Medium"],
  ["utm_campaign", "Campaign"],
  ["utm_term", "Term"],
  ["utm_content", "Content"],
  ["first_touch_channel", "First touch"],
  ["landing_path", "Landing page"],
];

async function staffNames(tx: Tx, ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (!unique.length) return new Map();
  const { rows } = await tx.query<{ id: string; full_name: string }>("select * from core.fn_staff_names($1::uuid[])", [unique]);
  return new Map(rows.map((r) => [r.id, r.full_name]));
}

function toRow(r: InboxRow, names: Map<string, string>): EnquiryRow {
  return {
    id: r.id,
    reference: r.reference,
    unitSlug: r.unit_slug,
    unitName: r.unit_name,
    serviceKey: r.service_key,
    source: r.source,
    status: isEnquiryStatus(r.status) ? r.status : "new",
    ownerId: r.owner_id,
    ownerName: r.owner_id ? (names.get(r.owner_id) ?? "Team member") : null,
    dueAt: r.due_at,
    firstResponseAt: r.first_response_at,
    createdAt: r.created_at,
    customerName: r.customer_name,
    overdue: r.overdue,
  };
}

function statusesFor(view: EnquiryFilters["view"]): string[] | null {
  if (view === "all") return null;
  if (view === "open") return [...OPEN_STATUSES];
  return [view];
}

/** Every query runs as the signed-in user, so RLS decides what is visible (FND-AUTH-03, D-021). */
export function liveEnquiryRepo(actor: Extract<Actor, { kind: "user" }>): EnquiryRepo {
  const tx = <T>(fn: (t: Tx) => Promise<T>) => withTx(actor, fn);

  return {
    mode: "live",
    viewerId: actor.userId,

    units: () =>
      tx(async (t) => {
        const { rows } = await t.query<{ slug: string; name: string }>(
          "select slug, name from core.business_units u where u.status = 'active' and exists (select 1 from core.auth_units_with('crm.enquiry.read') x where x = u.id) order by name",
        );
        return rows;
      }),

    list: (f) =>
      tx(async (t) => {
        const openOrder = f.view === "open" || (f.view !== "all" && OPEN_STATUSES.includes(f.view));
        const cursor = decodeCursor(f.cursor);
        const q = f.q?.trim().slice(0, 80) || null;
        const params: unknown[] = [statusesFor(f.view), f.unit || null, Boolean(f.overdue), Boolean(f.mine), q?.replace(/[\\%_]/g, (c) => `\\${c}`) ?? null];
        let cursorSql = "";
        if (cursor) {
          params.push(cursor.at, cursor.id, cursor.replied);
          cursorSql = openOrder
            ? "and (i.first_response_at is not null, i.due_at, i.id) > ($8::boolean, $6::timestamptz, $7::uuid)"
            : "and (i.created_at, i.id) < ($6::timestamptz, $7::uuid)";
        }
        const where = `
          where ($1::text[] is null or i.status::text = any ($1))
            and ($2::text is null or i.unit_slug = $2)
            and (not $3 or i.overdue)
            and (not $4 or i.owner_id = auth.uid())
            and ($5::text is null or i.reference ilike $5 || '%' or i.customer_name ilike '%' || $5 || '%')`;
        const { rows } = await t.query<InboxRow>(
          `select i.* from crm.enquiry_inbox i ${where} ${cursorSql}
           order by ${openOrder ? "(i.first_response_at is not null) asc, i.due_at asc, i.id asc" : "i.created_at desc, i.id desc"} limit ${PAGE_SIZE + 1}`,
          params,
        );
        const page = rows.slice(0, PAGE_SIZE);
        const last = page.at(-1);
        const counts = await t.query<{ status: string; n: string; overdue: string }>(
          `select status::text, count(*) as n, count(*) filter (where overdue) as overdue
           from crm.enquiry_inbox i where ($1::text is null or i.unit_slug = $1) and (not $2 or i.owner_id = auth.uid())
           group by status`,
          [f.unit || null, Boolean(f.mine)],
        );
        const c = Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, 0])) as EnquiryPage["counts"];
        c.open = 0;
        c.all = 0;
        c.overdue = 0;
        for (const r of counts.rows) {
          if (isEnquiryStatus(r.status)) c[r.status] = Number(r.n);
          c.all += Number(r.n);
          c.overdue += Number(r.overdue);
          if (isEnquiryStatus(r.status) && OPEN_STATUSES.includes(r.status)) c.open += Number(r.n);
        }
        const names = await staffNames(t, page.map((r) => r.owner_id));
        return {
          items: page.map((r) => toRow(r, names)),
          nextCursor:
            rows.length > PAGE_SIZE && last ? encodeCursor(openOrder ? last.due_at : last.created_at, last.id, Boolean(last.first_response_at)) : null,
          counts: c,
        };
      }),

    get: (id) =>
      tx(async (t) => {
        const base = await t.query<InboxRow & Record<string, unknown>>(
          `select i.*, e.details, e.lost_reason, e.utm_source, e.utm_medium, e.utm_campaign, e.utm_term, e.utm_content,
                  e.first_touch_channel, e.landing_path,
                  c.id as c_id, c.full_name as c_name, c.email as c_email, c.phone_e164 as c_phone,
                  c.email_verified_at is not null as c_email_verified, c.phone_verified_at is not null as c_phone_verified
           from crm.enquiry_inbox i join crm.enquiries e on e.id = i.id left join crm.customers c on c.id = i.customer_id
           where i.id = $1`,
          [id],
        );
        const r = base.rows[0];
        if (!r) return null;
        const unitId = r.business_unit_id;
        // Sequential: a pg client runs one query at a time (parallel calls are deprecated in pg 8, removed in 9).
        const perms = await t.query<{ write: boolean; note: boolean }>(
          "select core.auth_has_permission('crm.enquiry.write', $1) as write, core.auth_has_permission('crm.note.write', $1) as note",
          [unitId],
        );
        const history = await t.query<{ id: string; from_status: string | null; to_status: string; reason: string | null; actor_id: string | null; created_at: Date }>(
          "select id, from_status::text, to_status::text, reason, actor_id, created_at from crm.enquiry_status_history where enquiry_id = $1",
          [id],
        );
        const notes = await t.query<{ id: string; body: string; author_id: string; created_at: Date }>(
          `select n.id, n.body, n.author_id, n.created_at from crm.notes n
           where n.business_unit_id = $2 and (n.enquiry_id = $1 or (n.enquiry_id is null and n.customer_id = $3))`,
          [id, unitId, r.c_id ?? null],
        );
        const { write, note } = perms.rows[0]!;
        const assignable = write
          ? (await t.query<{ id: string; full_name: string }>("select * from crm.fn_assignable_staff($1)", [unitId])).rows.map((s) => ({ id: s.id, name: s.full_name }))
          : [];
        const names = await staffNames(t, [r.owner_id, ...history.rows.map((h) => h.actor_id), ...notes.rows.map((n) => n.author_id)]);
        const timeline: TimelineItem[] = [
          ...history.rows.map((h): TimelineItem => ({
            kind: "status",
            id: h.id,
            at: h.created_at,
            from: isEnquiryStatus(h.from_status) ? h.from_status : null,
            to: isEnquiryStatus(h.to_status) ? h.to_status : "new",
            reason: h.reason,
            actorName: h.actor_id ? (names.get(h.actor_id) ?? "Team member") : null,
          })),
          ...notes.rows.map((n): TimelineItem => ({ kind: "note", id: n.id, at: n.created_at, body: n.body, authorName: names.get(n.author_id) ?? "Team member" })),
        ].sort((a, b) => b.at.getTime() - a.at.getTime());

        const detail: EnquiryDetail = {
          ...toRow(r, names),
          unitId,
          customer: r.c_id
            ? {
                id: String(r.c_id),
                fullName: String(r.c_name),
                email: (r.c_email as string | null) ?? null,
                phone: (r.c_phone as string | null) ?? null,
                emailVerified: Boolean(r.c_email_verified),
                phoneVerified: Boolean(r.c_phone_verified),
              }
            : null,
          details: (r.details as Record<string, unknown>) ?? {},
          attribution: ATTRIBUTION.flatMap(([k, label]) => (r[k] ? [{ label, value: String(r[k]) }] : [])),
          lostReason: (r.lost_reason as string | null) ?? null,
          timeline,
          canWrite: write,
          canNote: note,
          assignable,
        };
        return detail;
      }),

    transition: (id, to, reason) => tx(async (t) => void (await t.query("select crm.fn_enquiry_transition($1, $2, $3)", [id, to, reason]))),
    assign: (id, ownerId) => tx(async (t) => void (await t.query("select crm.fn_assign_enquiry($1, $2)", [id, ownerId]))),
    addNote: (id, body) =>
      tx(async (t) => {
        const { rows } = await t.query<{ customer_id: string; business_unit_id: string }>(
          "select customer_id, business_unit_id from crm.enquiries where id = $1",
          [id],
        );
        const e = rows[0];
        if (!e) return;
        await t.query("select crm.fn_add_note($1, $2, $3, $4)", [e.customer_id, e.business_unit_id, body, id]);
      }),
  };
}

