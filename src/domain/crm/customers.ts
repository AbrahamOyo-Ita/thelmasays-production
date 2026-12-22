import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";

/**
 * FND-CRM-01..05: one record per person across every business. Every read runs as the signed-in staff member,
 * so RLS decides what they see: customers of their businesses, notes of their businesses, money only with finance.read.
 */
export type CustomerRow = {
  id: string; name: string; email: string | null; phone: string | null; hasAccount: boolean; createdAt: Date;
  enquiries: number; lastActivityAt: Date; units: string[];
};

export const CUSTOMER_PAGE = 30;

export async function listCustomers(actor: UserActor, q: string, page: number): Promise<{ rows: CustomerRow[]; more: boolean; duplicates: number }> {
  const term = q.trim().slice(0, 80);
  return withTx(actor, async (tx) => {
    const rows = (await tx.query<{ id: string; full_name: string; email: string | null; phone_e164: string | null; has_account: boolean; created_at: Date; enquiries: number; last_at: Date | null; units: string[] | null }>(
      `select c.id, c.full_name, c.email, c.phone_e164, c.user_id is not null as has_account, c.created_at,
              (select count(*)::int from crm.enquiries e where e.customer_id = c.id) as enquiries,
              (select max(e.created_at) from crm.enquiries e where e.customer_id = c.id) as last_at,
              (select array_agg(distinct u.name order by u.name) from crm.enquiries e join core.business_units u on u.id = e.business_unit_id where e.customer_id = c.id) as units
       from crm.customers c
       where c.merged_into_id is null
         and ($1 = '' or c.full_name ilike '%' || $1 || '%' or c.email ilike '%' || $1 || '%' or c.phone_e164 like '%' || regexp_replace($1, '[^0-9]', '', 'g') || '%' and regexp_replace($1, '[^0-9]', '', 'g') <> '')
       order by coalesce((select max(e.created_at) from crm.enquiries e where e.customer_id = c.id), c.created_at) desc, c.id desc
       limit $2 offset $3`,
      [term.replace(/[%_\\]/g, ""), CUSTOMER_PAGE + 1, Math.max(0, page) * CUSTOMER_PAGE],
    )).rows;
    const duplicates = (await tx.query<{ n: number }>("select count(*)::int as n from crm.duplicate_candidates where status = 'open'")).rows[0]!.n;
    return {
      more: rows.length > CUSTOMER_PAGE,
      duplicates,
      rows: rows.slice(0, CUSTOMER_PAGE).map((r) => ({
        id: r.id, name: r.full_name, email: r.email, phone: r.phone_e164, hasAccount: r.has_account, createdAt: r.created_at,
        enquiries: r.enquiries, lastActivityAt: r.last_at ?? r.created_at, units: r.units ?? [],
      })),
    };
  });
}

export type CustomerDetail = {
  id: string; name: string; email: string | null; emailVerified: boolean; phone: string | null; phoneVerified: boolean; hasAccount: boolean; createdAt: Date;
  enquiries: { id: string; reference: string; unit: string; service: string; status: string; createdAt: Date }[];
  notes: { id: string; unit: string; body: string; createdAt: Date; mine: boolean }[];
  invoices: { number: string; unit: string; totalKobo: string; outstandingKobo: string; status: string | null; issuedAt: Date }[] | null;
  registrations: { reference: string; programme: string; status: string; createdAt: Date }[];
  orders: { reference: string; event: string; status: string; totalKobo: string; createdAt: Date }[];
  noteUnits: { id: string; name: string }[];
  duplicates: { id: string; candidateId: string; name: string; email: string | null; phone: string | null; reason: string }[];
  canMerge: boolean;
};

export async function getCustomer(actor: UserActor, id: string): Promise<CustomerDetail | null> {
  return withTx(actor, async (tx) => {
    const c = (await tx.query<{ id: string; full_name: string; email: string | null; email_verified_at: Date | null; phone_e164: string | null; phone_verified_at: Date | null; user_id: string | null; created_at: Date; merged_into_id: string | null }>(
      "select id, full_name, email, email_verified_at, phone_e164, phone_verified_at, user_id, created_at, merged_into_id from crm.customers where id = $1", [id],
    )).rows[0];
    if (!c || c.merged_into_id) return null;
    const enquiries = (await tx.query(
      `select e.id, e.reference, u.name as unit, e.service_key, e.status, e.created_at from crm.enquiries e join core.business_units u on u.id = e.business_unit_id
       where e.customer_id = $1 order by e.created_at desc limit 50`, [id])).rows;
    const notes = (await tx.query(
      `select n.id, u.name as unit, n.body, n.created_at, n.author_id = auth.uid() as mine from crm.notes n join core.business_units u on u.id = n.business_unit_id
       where n.customer_id = $1 order by n.created_at desc limit 50`, [id])).rows;
    const canSeeMoney = (await tx.query<{ ok: boolean }>(
      "select exists (select 1 from core.business_units u where core.auth_has_permission('finance.read', u.id)) as ok")).rows[0]!.ok;
    const invoices = canSeeMoney ? (await tx.query(
      `select b.number, u.name as unit, b.total_kobo, b.outstanding_kobo, b.payment_status, i.issued_at from fin.invoice_balance b
       join fin.invoices i on i.id = b.invoice_id join core.business_units u on u.id = b.business_unit_id
       where b.customer_id = $1 and b.invoice_status = 'issued' order by i.issued_at desc limit 50`, [id])).rows : null;
    const registrations = (await tx.query(
      `select r.reference, p.title as programme, r.status, r.created_at from ops.registrations r join ops.cohorts co on co.id = r.cohort_id
       join ops.programmes p on p.id = co.programme_id where r.customer_id = $1 order by r.created_at desc limit 30`, [id])).rows;
    const orders = (await tx.query(
      `select o.reference, ev.name as event, o.status, o.total_kobo, o.created_at from evt.orders o join evt.events ev on ev.id = o.event_id
       where o.customer_id = $1 order by o.created_at desc limit 30`, [id])).rows;
    const noteUnits = (await tx.query<{ id: string; name: string }>(
      "select id, name from core.business_units where core.auth_has_permission('crm.note.write', id) order by name")).rows;
    const canMerge = (await tx.query<{ ok: boolean }>("select core.auth_has_permission('crm.merge') as ok")).rows[0]!.ok;
    const duplicates = canMerge ? (await tx.query(
      `select d.id as candidate_id, o.id, o.full_name, o.email, o.phone_e164, d.reason from crm.duplicate_candidates d
       join crm.customers o on o.id = case when d.customer_id = $1 then d.possible_duplicate_id else d.customer_id end
       where d.status = 'open' and $1 in (d.customer_id, d.possible_duplicate_id) and o.merged_into_id is null`, [id])).rows : [];
    return {
      id: c.id, name: c.full_name, email: c.email, emailVerified: Boolean(c.email_verified_at), phone: c.phone_e164, phoneVerified: Boolean(c.phone_verified_at),
      hasAccount: Boolean(c.user_id), createdAt: c.created_at,
      enquiries: enquiries.map((e) => ({ id: e.id, reference: e.reference, unit: e.unit, service: e.service_key, status: e.status, createdAt: e.created_at })),
      notes: notes.map((n) => ({ id: n.id, unit: n.unit, body: n.body, createdAt: n.created_at, mine: n.mine })),
      invoices: invoices?.map((i) => ({ number: i.number, unit: i.unit, totalKobo: i.total_kobo, outstandingKobo: i.outstanding_kobo, status: i.payment_status, issuedAt: i.issued_at })) ?? null,
      registrations: registrations.map((r) => ({ reference: r.reference, programme: r.programme, status: r.status, createdAt: r.created_at })),
      orders: orders.map((o) => ({ reference: o.reference, event: o.event, status: o.status, totalKobo: o.total_kobo, createdAt: o.created_at })),
      noteUnits,
      duplicates: duplicates.map((d) => ({ id: d.id, candidateId: d.candidate_id, name: d.full_name, email: d.email, phone: d.phone_e164, reason: d.reason })),
      canMerge,
    };
  });
}

export async function addCustomerNote(actor: UserActor, customerId: string, unitId: string, body: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select crm.fn_add_note($1, $2, $3, null)", [customerId, unitId, body]));
}

/** FND-CRM-03: keep one record; every reference to the other moves across in one transaction, audited. */
export async function mergeCustomers(actor: UserActor, keepId: string, mergeId: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select crm.fn_merge_customers($1, $2)", [keepId, mergeId]));
}

export async function dismissDuplicate(actor: UserActor, candidateId: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select crm.fn_dismiss_duplicate($1)", [candidateId]));
}
