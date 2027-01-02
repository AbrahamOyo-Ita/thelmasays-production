import "server-only";
import { withTx, type Tx } from "@/lib/db/server";
import type { UserActor } from "@/lib/auth/actor";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUS_TONE, type EnquiryStatus } from "@/domain/crm/enquiry-status";
import { formatTime, TZ } from "@/lib/time";
import { pctChange, unitShort, type TodayData, type TodayKpi, type TodayNeedsYou } from "./today-types";

/** Start of today and of this week (Monday), in Lagos, as timestamptz. */
const BOUNDS = `select date_trunc('day', now() at time zone '${TZ}') at time zone '${TZ}' as today,
                       date_trunc('week', now() at time zone '${TZ}') at time zone '${TZ}' as week`;

const EXCEPTION_LABEL: Record<string, string> = {
  amount_mismatch: "Amount does not match invoice",
  currency_mismatch: "Currency does not match invoice",
  unknown_reference: "Unknown payment reference",
  paid_after_expiry: "Paid after the link expired",
  invoice_void: "Paid on a void invoice",
  overpayment: "Paid more than was owed",
  client_amount_ignored: "Client sent its own amount",
};

function when(d: Date, now: Date): string {
  const day = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(x);
  if (day(d) === day(now)) return formatTime(d);
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: TZ }).format(d);
}

/**
 * FND-ADM Today view from real records only. Every query runs as the signed-in staff member, so RLS decides
 * which businesses and which money they see (D-021). Nothing here invents or pads numbers: empty means empty.
 */
export async function liveToday(actor: UserActor, now = new Date()): Promise<TodayData> {
  return withTx(actor, async (tx) => {
    const { rows: access } = await tx.query<{ money: boolean }>("select exists (select 1 from core.auth_units_with('finance.read')) as money");
    const money = access[0]?.money ?? false;

    // One connection, one query at a time (pg does not run queries in parallel on a client).
    const counts = await enquiryCounts(tx);
    const won = await wonCounts(tx);
    const collections = money ? await collectionTotals(tx) : null;
    const trend = await monthly(tx, money);
    const needsYou = await needs(tx, money);
    const nextUp = await replyNext(tx);
    const activity = await recent(tx, money, now);
    const units = await tx.query<{ slug: string; name: string }>(
      "select slug, name from core.business_units u where u.status = 'active' and exists (select 1 from core.auth_units_with('crm.enquiry.read') x where x = u.id) order by name",
    );

    const kpis: TodayKpi[] = [
      { key: "enquiries", label: "New enquiries today", value: String(counts.newToday), money: false, deltaPct: pctChange(counts.newToday, counts.newYesterday), goodWhenDown: false, href: "/admin/enquiries?view=new", icon: "enquiries", tone: "pink" },
      { key: "overdue", label: "Overdue replies", value: String(counts.overdue), money: false, deltaPct: null, goodWhenDown: true, href: "/admin/enquiries?overdue=1", icon: "clock", tone: "burgundy" },
      { key: "won", label: "Won this week", value: String(won.thisWeek), money: false, deltaPct: pctChange(won.thisWeek, won.lastWeek), goodWhenDown: false, href: "/admin/enquiries?view=won", icon: "sparkle", tone: "pink" },
      collections
        ? { key: "outstanding", label: "Outstanding", value: collections.outstandingKobo, money: true, deltaPct: null, goodWhenDown: true, href: "/admin/finance", icon: "wallet", tone: "burgundy" }
        : { key: "open", label: "Open enquiries", value: String(counts.open), money: false, deltaPct: null, goodWhenDown: false, href: "/admin/enquiries", icon: "inbox", tone: "burgundy" },
    ];

    return {
      mode: "live",
      collections,
      kpis,
      trend,
      needsYou,
      nextUp,
      nextUpTitle: "Reply next",
      activity,
      units: units.rows.map((u) => ({ ...u, short: unitShort(u.name) })),
    };
  });
}

async function enquiryCounts(tx: Tx) {
  const { rows } = await tx.query<{ new_today: number; new_yesterday: number; overdue: number; open: number }>(
    `with b as (${BOUNDS})
     select count(*) filter (where e.created_at >= b.today)::int as new_today,
            count(*) filter (where e.created_at >= b.today - interval '1 day' and e.created_at < now() - interval '1 day')::int as new_yesterday,
            count(*) filter (where e.status in ('new', 'in_progress') and e.due_at < now() and e.first_response_at is null)::int as overdue,
            count(*) filter (where e.status in ('new', 'in_progress', 'quoted'))::int as open
     from crm.enquiries e, b`,
  );
  const r = rows[0]!;
  return { newToday: r.new_today, newYesterday: r.new_yesterday, overdue: r.overdue, open: r.open };
}

async function wonCounts(tx: Tx) {
  const { rows } = await tx.query<{ this_week: number; last_week: number }>(
    `with b as (${BOUNDS})
     select count(*) filter (where h.created_at >= b.week)::int as this_week,
            count(*) filter (where h.created_at >= b.week - interval '7 days' and h.created_at < now() - interval '7 days')::int as last_week
     from crm.enquiry_status_history h join crm.enquiries e on e.id = h.enquiry_id, b
     where h.to_status = 'won' and h.created_at >= b.week - interval '7 days'`,
  );
  return { thisWeek: rows[0]?.this_week ?? 0, lastWeek: rows[0]?.last_week ?? 0 };
}

async function collectionTotals(tx: Tx): Promise<NonNullable<TodayData["collections"]>> {
  const { rows } = await tx.query<{ today: string; same_day_last_week: string; week: string; outstanding: string }>(
    `with b as (${BOUNDS}),
     t as (select t.amount_kobo, t.paid_at from fin.payment_transactions t, b
           where t.status = 'succeeded' and t.paid_at >= least(b.week, b.today - interval '7 days'))
     select coalesce(sum(t.amount_kobo) filter (where t.paid_at >= b.today), 0)::text as today,
            coalesce(sum(t.amount_kobo) filter (where t.paid_at >= b.today - interval '7 days' and t.paid_at < now() - interval '7 days'), 0)::text as same_day_last_week,
            coalesce(sum(t.amount_kobo) filter (where t.paid_at >= b.week), 0)::text as week,
            (select coalesce(sum(outstanding_kobo), 0) from fin.invoice_balance where invoice_status = 'issued')::text as outstanding
     from b left join t on true`,
  );
  const r = rows[0]!;
  return { todayKobo: r.today, deltaPct: pctChange(Number(r.today), Number(r.same_day_last_week)), weekKobo: r.week, outstandingKobo: r.outstanding };
}

async function monthly(tx: Tx, money: boolean): Promise<TodayData["trend"]> {
  const { rows } = await tx.query<{ label: string; collections: string; enquiries: number; won: number }>(
    `with m as (
       select generate_series(date_trunc('month', now() at time zone '${TZ}') - interval '11 months',
                              date_trunc('month', now() at time zone '${TZ}'), interval '1 month') as start)
     select to_char(m.start, 'Mon') as label,
            ${money ? `(select coalesce(sum(t.amount_kobo), 0) from fin.payment_transactions t
               where t.status = 'succeeded' and t.paid_at >= m.start at time zone '${TZ}'
                 and t.paid_at < (m.start + interval '1 month') at time zone '${TZ}')::text` : "'0'"} as collections,
            (select count(*) from crm.enquiries e
               where e.created_at >= m.start at time zone '${TZ}' and e.created_at < (m.start + interval '1 month') at time zone '${TZ}')::int as enquiries,
            (select count(*) from crm.enquiry_status_history h join crm.enquiries e on e.id = h.enquiry_id
               where h.to_status = 'won' and h.created_at >= m.start at time zone '${TZ}'
                 and h.created_at < (m.start + interval '1 month') at time zone '${TZ}')::int as won
     from m order by m.start`,
  );
  const series: TodayData["trend"]["series"] = [];
  if (money) series.push({ key: "collections", label: "Collections", kind: "naira", values: rows.map((r) => r.collections) });
  series.push({ key: "enquiries", label: "Enquiries", kind: "count", values: rows.map((r) => String(r.enquiries)) });
  series.push({ key: "won", label: "Won", kind: "count", values: rows.map((r) => String(r.won)) });
  return { months: rows.map((r) => r.label), series };
}

async function needs(tx: Tx, money: boolean): Promise<TodayNeedsYou[]> {
  const items: TodayNeedsYou[] = [];
  if (money) {
    const refunds = await tx.query<{ id: string; amount_kobo: string; unit: string; number: string; can_approve: boolean }>(
      `select r.id, r.amount_kobo::text, u.name as unit, i.number,
              core.auth_has_permission('finance.refund.approve', r.business_unit_id) as can_approve
       from fin.refunds r join fin.invoices i on i.id = r.invoice_id join core.business_units u on u.id = r.business_unit_id
       where r.status = 'requested' order by r.created_at limit 5`,
    );
    for (const r of refunds.rows) {
      items.push({
        id: `refund:${r.id}`, kind: "Refund approval", unit: r.unit, title: `${r.number} · refund requested`, amountKobo: r.amount_kobo,
        status: { tone: "warning", label: "Refund pending" }, approvable: r.can_approve,
        effect: "The money goes back to the customer's original payment method. Paystack usually takes 3 to 5 working days.",
        href: "/admin/finance",
      });
    }
    // D-034: bank transfer receipts waiting for someone to check the bank. Amount entry happens on the review page.
    const transfers = await tx.query<{ id: string; number: string; unit: string; amount: string }>(
      `select t.id, i.number, u.name as unit, coalesce(t.claimed_amount_kobo, t.expected_amount_kobo)::text as amount
       from fin.bank_transfers t join fin.invoices i on i.id = t.invoice_id join core.business_units u on u.id = t.business_unit_id
       where t.status = 'submitted' order by t.created_at limit 5`,
    );
    for (const t of transfers.rows) {
      items.push({
        id: `transfer:${t.id}`, kind: "Transfer to confirm", unit: t.unit, title: `${t.number} · receipt uploaded`, amountKobo: t.amount,
        status: { tone: "warning", label: "Check your bank" }, approvable: false, effect: "", href: `/admin/finance/transfers/${t.id}`,
      });
    }
    const exceptions = await tx.query<{ id: string; kind: string; unit: string | null; reference: string | null; received: string | null }>(
      `select x.id, x.kind, u.name as unit, coalesce(pi.reference, t.reference) as reference, x.received_amount_kobo::text as received
       from fin.payment_exceptions x
       left join fin.payment_intents pi on pi.id = x.intent_id
       left join fin.payment_transactions t on t.id = x.transaction_id
       left join core.business_units u on u.id = x.business_unit_id
       where x.status = 'open' order by x.created_at limit 5`,
    );
    for (const x of exceptions.rows) {
      items.push({
        id: `exception:${x.id}`, kind: "Payment exception", unit: x.unit ?? "Unknown business",
        title: `${x.reference ?? "No reference"} · ${EXCEPTION_LABEL[x.kind] ?? x.kind}`, amountKobo: x.received ?? undefined,
        status: { tone: "danger", label: "Exception" }, approvable: false, effect: "", href: "/admin/finance",
      });
    }
  }
  const overdue = await tx.query<{ id: string; reference: string; unit_name: string; service_key: string }>(
    "select id, reference, unit_name, service_key from crm.enquiry_inbox where overdue order by due_at limit 3",
  );
  for (const e of overdue.rows) {
    items.push({
      id: `enquiry:${e.id}`, kind: "Overdue reply", unit: e.unit_name, title: `${e.reference} · waiting for a first reply`,
      status: { tone: "danger", label: "Overdue" }, approvable: false, effect: "", href: `/admin/enquiries/${e.id}`,
    });
  }
  return items;
}

async function replyNext(tx: Tx): Promise<TodayData["nextUp"]> {
  const { rows } = await tx.query<{ id: string; reference: string; unit_name: string; due_at: Date; service_key: string }>(
    `select id, reference, unit_name, due_at, service_key from crm.enquiry_inbox
     where status in ('new', 'in_progress') and first_response_at is null and not overdue
     order by due_at limit 3`,
  );
  return rows.map((r) => ({ id: r.id, time: formatTime(r.due_at), title: `Reply to ${r.reference}`, meta: `${r.unit_name} · ${r.service_key.replace(/[_-]+/g, " ")}`, href: `/admin/enquiries/${r.id}` }));
}

async function recent(tx: Tx, money: boolean, now: Date): Promise<TodayData["activity"]> {
  const { rows } = await tx.query<{ id: string; at: Date; kind: string; ref: string; status: EnquiryStatus | null; unit: string }>(
    `(select e.id::text, e.created_at as at, 'enquiry' as kind, e.reference as ref, null::crm.enquiry_status as status, u.name as unit
        from crm.enquiries e join core.business_units u on u.id = e.business_unit_id order by e.created_at desc limit 8)
     union all
     (select h.id::text, h.created_at, 'status', e.reference, h.to_status, u.name
        from crm.enquiry_status_history h join crm.enquiries e on e.id = h.enquiry_id join core.business_units u on u.id = e.business_unit_id
        where h.from_status is not null order by h.created_at desc limit 8)
     ${money ? `union all
     (select t.id::text, coalesce(t.verified_at, t.created_at), 'payment', t.reference, null, u.name
        from fin.payment_transactions t join core.business_units u on u.id = t.business_unit_id
        where t.status = 'succeeded' order by coalesce(t.verified_at, t.created_at) desc limit 8)` : ""}
     order by at desc limit 6`,
  );
  return rows.map((r) => ({
    id: `${r.kind}:${r.id}`,
    at: when(r.at, now),
    text: r.kind === "enquiry" ? `New enquiry ${r.ref}` : r.kind === "payment" ? `Payment verified, ${r.ref}` : `${r.ref} moved to ${ENQUIRY_STATUS_LABEL[r.status!].toLowerCase()}`,
    unit: r.unit,
    tone: r.kind === "payment" ? "success" : r.kind === "enquiry" ? "info" : ENQUIRY_STATUS_TONE[r.status!],
  }));
}
