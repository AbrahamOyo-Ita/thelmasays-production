import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx, type Actor, type Tx } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import { guestInvoicePath, newGuestToken } from "@/lib/guest-token";
import { formatNaira } from "@/lib/money";
import { tokenFromScan } from "@/lib/ticket-scan";
import { formatDate, formatTime } from "@/lib/time";

/**
 * EVT-001..009, EVT-101..105: events, ticket types, 10 minute holds, multi-attendee orders, QR tickets and the door.
 * Stock, prices and states live in the database (evt schema). This module moves data in and out and sends email.
 */

const SERVICE: Actor = { kind: "service" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKET_TOKEN = /^[A-Za-z0-9_-]{22}$/;

export type EventStatus = "draft" | "published" | "cancelled" | "completed";
export type OrderStatus = "reserved" | "awaiting_review" | "confirmed" | "expired" | "cancelled";
export type TicketStatus = "reserved" | "valid" | "used" | "cancelled" | "refunded";
export type TicketsDeps = { sendEmail: SendEmail; origin: string };

// ---------------------------------------------------------------- tokens (EVT-005)

/** A random 128-bit ticket token. Only its SHA-256 reaches the database; the QR and the ticket link carry the token. */
export function newTicketToken(): { token: string; hash: Buffer } {
  const token = randomBytes(16).toString("base64url");
  return { token, hash: hashTicketToken(token)! };
}

export function hashTicketToken(token: string | null | undefined): Buffer | null {
  if (!token || !TICKET_TOKEN.test(token)) return null;
  return createHash("sha256").update(token).digest();
}

export const ticketPath = (token: string) => `/t/${token}`;

export { tokenFromScan } from "@/lib/ticket-scan";

// ---------------------------------------------------------------- public

export type PublicEventCard = {
  slug: string; name: string; theme: string; summary: string; venue: string; startsAt: Date; endsAt: Date;
  fromKobo: string | null; onSale: boolean; soldOut: boolean; unitSlug: string;
};

export async function listPublicEvents(): Promise<PublicEventCard[]> {
  return withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{ slug: string; name: string; theme: string; summary: string; venue: string; starts_at: Date; ends_at: Date; from_kobo: string | null; on_sale: boolean; sold_out: boolean; unit_slug: string }>(
      "select * from evt.fn_public_events()");
    return rows.map((r) => ({ slug: r.slug, name: r.name, theme: r.theme, summary: r.summary, venue: r.venue, startsAt: r.starts_at, endsAt: r.ends_at,
      fromKobo: r.from_kobo, onSale: r.on_sale, soldOut: r.sold_out, unitSlug: r.unit_slug }));
  });
}

export type PublicTicketType = { id: string; name: string; description: string; priceKobo: string; left: number; perOrderLimit: number; onSale: boolean; codeOnly: boolean };
export type PublicEvent = {
  id: string; slug: string; name: string; theme: string; summary: string; venue: string; address: string; startsAt: Date; endsAt: Date;
  policies: string; onSale: boolean; salesOpenAt: Date | null; eventLeft: number; ticketTypes: PublicTicketType[];
};

type PublicEventJson = {
  id: string; slug: string; name: string; theme: string; summary: string; venue: string; address: string; starts_at: string; ends_at: string;
  policies: string; on_sale: boolean; sales_open_at: string | null; event_left: number;
  ticket_types: { id: string; name: string; description: string; price_kobo: string; left: number; per_order_limit: number; on_sale: boolean; code_only: boolean }[];
};

export async function getPublicEvent(slug: string, accessCode?: string | null): Promise<PublicEvent | null> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const j = await withTx({ kind: "anon" }, async (tx) =>
    (await tx.query<{ e: PublicEventJson | null }>("select evt.fn_public_event($1, $2) as e", [slug, accessCode?.slice(0, 64) || null])).rows[0]?.e ?? null);
  if (!j) return null;
  return {
    id: j.id, slug: j.slug, name: j.name, theme: j.theme, summary: j.summary, venue: j.venue, address: j.address,
    startsAt: new Date(j.starts_at), endsAt: new Date(j.ends_at), policies: j.policies, onSale: j.on_sale,
    salesOpenAt: j.sales_open_at ? new Date(j.sales_open_at) : null, eventLeft: j.event_left,
    ticketTypes: j.ticket_types.map((t) => ({ id: t.id, name: t.name, description: t.description, priceKobo: String(t.price_kobo), left: t.left,
      perOrderLimit: t.per_order_limit, onSale: t.on_sale, codeOnly: t.code_only })),
  };
}

// ---------------------------------------------------------------- checkout (EVT-003, EVT-004, EVT-007)

export type ReserveInput = {
  eventId: string; buyerName: string; email: string; phone: string | null; accessCode: string | null; promoCode: string | null;
  items: { ticketTypeId: string; attendees: { name: string; email: string | null }[] }[];
  idempotencyKey: string;
};
export type ReserveResult = { reference: string; status: OrderStatus; payPath: string | null; expiresAt: Date | null; totalKobo: string; replay: boolean };

export async function reserveTickets(input: ReserveInput, deps: TicketsDeps): Promise<ReserveResult> {
  if (!UUID.test(input.eventId) || input.items.some((i) => !UUID.test(i.ticketTypeId))) throw new DomainError("NOT_FOUND", "That ticket is not on sale.");
  // Only ids and names go down. Prices are never read from the client.
  const items = input.items.map((i) => ({ ticket_type_id: i.ticketTypeId, attendees: i.attendees.map((a) => ({ name: a.name, email: a.email })) }));
  const r = await withTx(SERVICE, async (tx) => {
    const row = (await tx.query<{ order_id: string; reference: string; status: OrderStatus; invoice_id: string | null; expires_at: Date | null; total_kobo: string; created: boolean }>(
      "select * from evt.fn_reserve_tickets($1, $2, $3, $4, $5, $6, $7, $8)",
      [input.eventId, input.buyerName, input.email, input.phone, JSON.stringify(items), input.accessCode, input.promoCode, input.idempotencyKey])).rows[0]!;
    const payPath = row.invoice_id && row.status === "reserved" ? await issuePayLink(tx, row.invoice_id) : null;
    const ev = (await tx.query<{ name: string; starts_at: Date; venue: string }>("select e.name, e.starts_at, e.venue from evt.events e join evt.orders o on o.event_id = e.id where o.id = $1", [row.order_id])).rows[0]!;
    return { row, payPath, ev };
  });
  if (r.row.created && r.row.status === "reserved" && r.payPath) {
    await deps.sendEmail({
      to: input.email.trim().toLowerCase(),
      subject: `Your tickets are held: ${r.row.reference}`,
      text: `We are holding your tickets for ${r.ev.name} until ${r.row.expires_at ? formatTime(r.row.expires_at) : "soon"}.\n\n` +
        `To pay: ${formatNaira(BigInt(r.row.total_kobo))}\nPay by bank transfer and upload your receipt here:\n${deps.origin}${r.payPath}\n\n` +
        `Once your receipt is uploaded the tickets stay yours while we confirm the payment.\n\nReference: ${r.row.reference}\nHerHaven Conference, ThelmaSays`,
    }).catch((e) => console.error("ticket hold email failed", (e as { code?: string }).code ?? "unknown"));
  }
  if (r.row.status === "confirmed") await issueTickets(deps).catch((e) => console.error("ticket issue failed", (e as { code?: string }).code ?? "unknown"));
  return { reference: r.row.reference, status: r.row.status, payPath: r.payPath, expiresAt: r.row.expires_at, totalKobo: r.row.total_kobo, replay: !r.row.created };
}

async function issuePayLink(tx: Tx, invoiceId: string): Promise<string> {
  const { token, hash } = newGuestToken();
  await tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [invoiceId, hash]);
  const n = (await tx.query<{ number: string }>("select number from fin.invoices where id = $1", [invoiceId])).rows[0]!.number;
  return guestInvoicePath(n, token);
}

/** Pay page context for a ticket invoice, after the pay token was checked. */
export async function orderForInvoice(invoiceId: string) {
  const row = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ reference: string; status: OrderStatus; expires_at: Date | null; name: string; starts_at: Date; tickets: number }>(
      `select o.reference, o.status, o.expires_at, e.name, e.starts_at, (select count(*)::int from evt.tickets t where t.order_id = o.id) as tickets
       from evt.orders o join evt.events e on e.id = o.event_id where o.invoice_id = $1`, [invoiceId])).rows[0]);
  return row ? { reference: row.reference, status: row.status, expiresAt: row.expires_at, eventName: row.name, startsAt: row.starts_at, tickets: row.tickets } : null;
}

// ---------------------------------------------------------------- issuing

type Issued = { orderId: string; reference: string; buyerEmail: string; event: { name: string; starts_at: Date; venue: string; address: string };
  tickets: { name: string; email: string | null; type: string; token: string }[] };

/** Give every valid, unsent ticket a fresh token and email it. Runs after free orders, payment, and each minute from cron. */
export async function issueTickets(deps: TicketsDeps, onlyTicketIds?: string[]): Promise<number> {
  const orders = await withTx(SERVICE, async (tx) => {
    const ids = onlyTicketIds ?? (await tx.query<{ ticket_id: string }>("select ticket_id from evt.fn_tickets_to_send()")).rows.map((r) => r.ticket_id);
    const byOrder = new Map<string, Issued>();
    for (const id of ids) {
      const { token, hash } = newTicketToken();
      await tx.query("select evt.fn_set_ticket_token($1, $2)", [id, hash]);
      const d = (await tx.query<{ order_id: string; reference: string; email: string; attendee: string; attendee_email: string | null; type: string; name: string; starts_at: Date; venue: string; address: string }>(
        `select o.id as order_id, o.reference, o.email, a.full_name as attendee, a.email as attendee_email, tt.name as type, e.name, e.starts_at, e.venue, e.address
         from evt.tickets t join evt.orders o on o.id = t.order_id join evt.event_attendees a on a.id = t.attendee_id
         join evt.ticket_types tt on tt.id = t.ticket_type_id join evt.events e on e.id = t.event_id where t.id = $1`, [id])).rows[0]!;
      const o = byOrder.get(d.order_id) ?? { orderId: d.order_id, reference: d.reference, buyerEmail: d.email, event: d, tickets: [] };
      o.tickets.push({ name: d.attendee, email: d.attendee_email, type: d.type, token });
      byOrder.set(d.order_id, o);
    }
    return [...byOrder.values()];
  });
  for (const o of orders) {
    const when = `${formatDate(o.event.starts_at)}, ${formatTime(o.event.starts_at)}`;
    const where = [o.event.venue, o.event.address].filter(Boolean).join(", ");
    const lines = o.tickets.map((t) => `${t.name} (${t.type}): ${deps.origin}${ticketPath(t.token)}`).join("\n");
    await deps.sendEmail({
      to: o.buyerEmail,
      subject: `Your tickets: ${o.event.name}`,
      text: `You are going to ${o.event.name}.\n${when}${where ? `\n${where}` : ""}\n\nOpen each ticket to show its QR code at the door:\n${lines}\n\n` +
        `Each code works once. Keep the links private.\n\nReference: ${o.reference}\nHerHaven Conference, ThelmaSays`,
    }).catch((e) => console.error("ticket email failed", (e as { code?: string }).code ?? "unknown"));
    for (const t of o.tickets) {
      if (!t.email || t.email === o.buyerEmail) continue;
      await deps.sendEmail({
        to: t.email,
        subject: `Your ticket: ${o.event.name}`,
        text: `${t.name}, a ticket for ${o.event.name} was booked for you.\n${when}${where ? `\n${where}` : ""}\n\nShow this at the door:\n${deps.origin}${ticketPath(t.token)}\n\nReference: ${o.reference}\nHerHaven Conference, ThelmaSays`,
      }).catch(() => {});
    }
  }
  return orders.reduce((n, o) => n + o.tickets.length, 0);
}

/** Cron: expire holds (stock returns), then send any tickets that became valid. */
export async function sweepTickets(deps: TicketsDeps): Promise<{ expired: number; issued: number }> {
  const expired = await withTx(SERVICE, async (tx) => (await tx.query<{ n: number }>("select evt.fn_sweep_orders() as n")).rows[0]!.n);
  const issued = await issueTickets(deps);
  return { expired, issued };
}

export type TicketView = {
  reference: string; status: TicketStatus; usedAt: Date | null; attendee: string; ticketType: string; event: string; venue: string; address: string;
  startsAt: Date; endsAt: Date; slug: string;
};

export async function ticketByToken(token: string): Promise<TicketView | null> {
  const hash = hashTicketToken(token);
  if (!hash) return null;
  const j = await withTx({ kind: "anon" }, async (tx) =>
    (await tx.query<{ t: { reference: string; status: TicketStatus; used_at: string | null; attendee: string; ticket_type: string; event: string; venue: string; address: string; starts_at: string; ends_at: string; slug: string } | null }>(
      "select evt.fn_ticket_by_token($1) as t", [hash])).rows[0]?.t ?? null);
  return j ? { reference: j.reference, status: j.status, usedAt: j.used_at ? new Date(j.used_at) : null, attendee: j.attendee, ticketType: j.ticket_type,
    event: j.event, venue: j.venue, address: j.address, startsAt: new Date(j.starts_at), endsAt: new Date(j.ends_at), slug: j.slug } : null;
}

// ---------------------------------------------------------------- portal

export type MyOrder = { id: string; reference: string; status: OrderStatus; event: string; slug: string; venue: string; startsAt: Date; tickets: number; expiresAt: Date | null };

export async function listMyOrders(actor: UserActor): Promise<MyOrder[]> {
  const rows = await withTx(actor, async (tx) =>
    (await tx.query<{ o: { id: string; reference: string; status: OrderStatus; event: string; slug: string; venue: string; starts_at: string; tickets: number; expires_at: string | null }[] }>(
      "select crm.fn_my_orders() as o")).rows[0]!.o);
  return rows.map((r) => ({ id: r.id, reference: r.reference, status: r.status, event: r.event, slug: r.slug, venue: r.venue, startsAt: new Date(r.starts_at),
    tickets: r.tickets, expiresAt: r.expires_at ? new Date(r.expires_at) : null }));
}

/** New links for the caller's own confirmed order. Old QR codes stop working. */
export async function resendMyTickets(actor: UserActor, orderId: string, deps: TicketsDeps): Promise<number> {
  if (!UUID.test(orderId)) throw new DomainError("NOT_FOUND", "Order not found.");
  const ids = await withTx(actor, async (tx) => (await tx.query<{ id: string }>("select evt.fn_my_order_tickets($1) as id", [orderId])).rows.map((r) => r.id));
  return issueTickets(deps, ids);
}

// ---------------------------------------------------------------- staff

export type EventRow = { id: string; slug: string; name: string; status: EventStatus; startsAt: Date; venue: string; capacity: number; sold: number; admitted: number; canManage: boolean };

export async function listEvents(actor: UserActor): Promise<{ events: EventRow[]; units: { id: string; name: string }[] }> {
  return withTx(actor, async (tx) => {
    const events = (await tx.query<{ id: string; slug: string; name: string; status: EventStatus; starts_at: Date; venue: string; capacity: number; sold: number; admitted: number; can_manage: boolean }>(
      `select e.id, e.slug, e.name, e.status, e.starts_at, e.venue, e.capacity,
         (select count(*)::int from evt.tickets t where t.event_id = e.id and t.status in ('valid', 'used')) as sold,
         (select count(*)::int from evt.tickets t where t.event_id = e.id and t.status = 'used') as admitted,
         evt.can_manage(e.business_unit_id) as can_manage
       from evt.events e order by e.starts_at desc`)).rows;
    const units = (await tx.query<{ id: string; name: string }>(
      "select id, name from core.business_units where status = 'active' and kind = 'events' and core.auth_has_permission('events.manage', id) order by name")).rows;
    return { events: events.map((e) => ({ id: e.id, slug: e.slug, name: e.name, status: e.status, startsAt: e.starts_at, venue: e.venue, capacity: e.capacity,
      sold: e.sold, admitted: e.admitted, canManage: e.can_manage })), units };
  });
}

export type TicketTypeRow = {
  id: string; name: string; description: string; priceKobo: string; quantity: number; perOrderLimit: number; salesStartAt: Date | null; salesEndAt: Date | null;
  visibility: "public" | "code"; position: number; active: boolean; sold: number;
};
export type PromoRow = { id: string; code: string; kind: "fixed" | "percent"; amount: string; maxUses: number | null; used: number; active: boolean };
export type OrderRow = { id: string; reference: string; status: OrderStatus; buyer: string | null; email: string; tickets: number; totalKobo: string; createdAt: Date; expiresAt: Date | null };
export type EventDetail = {
  id: string; unitId: string; slug: string; name: string; theme: string; summary: string; venue: string; address: string; startsAt: Date; endsAt: Date;
  salesOpenAt: Date | null; salesCloseAt: Date | null; capacity: number; policies: string; status: EventStatus; canManage: boolean;
  ticketTypes: TicketTypeRow[]; promos: PromoRow[]; orders: OrderRow[];
};

export async function getEvent(actor: UserActor, id: string): Promise<EventDetail | null> {
  if (!UUID.test(id)) return null;
  return withTx(actor, async (tx) => {
    const e = (await tx.query<{ id: string; business_unit_id: string; slug: string; name: string; theme: string; summary: string; venue: string; address: string; starts_at: Date; ends_at: Date;
      sales_open_at: Date | null; sales_close_at: Date | null; capacity: number; policies: string; status: EventStatus; can_manage: boolean }>(
      "select e.*, evt.can_manage(e.business_unit_id) as can_manage from evt.events e where e.id = $1", [id])).rows[0];
    if (!e) return null;
    const types = (await tx.query<{ id: string; name: string; description: string; price_kobo: string; quantity: number; per_order_limit: number; sales_start_at: Date | null; sales_end_at: Date | null;
      visibility: "public" | "code"; position: number; active: boolean; sold: number }>(
      "select tt.*, evt.sold(tt.id) as sold from evt.ticket_types tt where tt.event_id = $1 order by tt.position, tt.price_kobo", [id])).rows;
    const promos = e.can_manage ? (await tx.query<{ id: string; code: string; kind: "fixed" | "percent"; amount: string; max_uses: number | null; used: number; active: boolean }>(
      `select p.id, p.code, p.kind, p.amount, p.max_uses, p.active,
         (select count(*)::int from evt.orders o where o.promo_code_id = p.id and o.status in ('confirmed', 'awaiting_review', 'reserved')) as used
       from evt.promo_codes p where p.event_id = $1 order by p.created_at`, [id])).rows : [];
    const orders = e.can_manage ? (await tx.query<{ id: string; reference: string; status: OrderStatus; buyer: string | null; email: string; tickets: number; total_kobo: string; created_at: Date; expires_at: Date | null }>(
      `select o.id, o.reference, o.status, c.full_name as buyer, o.email, (select count(*)::int from evt.tickets t where t.order_id = o.id) as tickets,
         o.total_kobo, o.created_at, o.expires_at
       from evt.orders o left join crm.customers c on c.id = o.customer_id where o.event_id = $1 and o.status <> 'expired' order by o.created_at desc limit 200`, [id])).rows : [];
    return {
      id: e.id, unitId: e.business_unit_id, slug: e.slug, name: e.name, theme: e.theme, summary: e.summary, venue: e.venue, address: e.address,
      startsAt: e.starts_at, endsAt: e.ends_at, salesOpenAt: e.sales_open_at, salesCloseAt: e.sales_close_at, capacity: e.capacity, policies: e.policies,
      status: e.status, canManage: e.can_manage,
      ticketTypes: types.map((t) => ({ id: t.id, name: t.name, description: t.description, priceKobo: t.price_kobo, quantity: t.quantity, perOrderLimit: t.per_order_limit,
        salesStartAt: t.sales_start_at, salesEndAt: t.sales_end_at, visibility: t.visibility, position: t.position, active: t.active, sold: t.sold })),
      promos: promos.map((p) => ({ id: p.id, code: p.code, kind: p.kind, amount: p.amount, maxUses: p.max_uses, used: p.used, active: p.active })),
      orders: orders.map((o) => ({ id: o.id, reference: o.reference, status: o.status, buyer: o.buyer, email: o.email, tickets: o.tickets, totalKobo: o.total_kobo,
        createdAt: o.created_at, expiresAt: o.expires_at })),
    };
  });
}

export type EventInput = {
  id: string | null; unitId: string; slug: string; name: string; theme: string; summary: string; venue: string; address: string;
  startsAt: Date; endsAt: Date; salesOpenAt: Date | null; salesCloseAt: Date | null; capacity: number; policies: string;
};

export async function saveEvent(actor: UserActor, e: EventInput): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string }>(
    "select evt.fn_save_event($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) as id",
    [e.id, e.unitId, e.slug, e.name, e.theme, e.summary, e.venue, e.address, e.startsAt, e.endsAt, e.salesOpenAt, e.salesCloseAt, e.capacity, e.policies])).rows[0]!.id);
}

export async function transitionEvent(actor: UserActor, id: string, to: EventStatus): Promise<void> {
  await withTx(actor, (tx) => tx.query("select evt.fn_event_transition($1, $2)", [id, to]));
}

export type TicketTypeInput = {
  id: string | null; eventId: string; name: string; description: string; priceKobo: bigint; quantity: number; perOrderLimit: number;
  salesStartAt: Date | null; salesEndAt: Date | null; visibility: "public" | "code"; accessCode: string | null; position: number; active: boolean;
};

export async function saveTicketType(actor: UserActor, t: TicketTypeInput): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string }>(
    "select evt.fn_save_ticket_type($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) as id",
    [t.id, t.eventId, t.name, t.description, t.priceKobo.toString(), t.quantity, t.perOrderLimit, t.salesStartAt, t.salesEndAt, t.visibility, t.accessCode, t.position, t.active])).rows[0]!.id);
}

export async function savePromoCode(actor: UserActor, p: { eventId: string; code: string; kind: "fixed" | "percent"; amount: bigint; maxUses: number | null }): Promise<void> {
  await withTx(actor, (tx) => tx.query("select evt.fn_save_promo_code($1, $2, $3, $4, $5, null, null)", [p.eventId, p.code, p.kind, p.amount.toString(), p.maxUses]));
}

export async function cancelOrder(actor: UserActor, id: string, reason: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select evt.fn_cancel_order($1, $2)", [id, reason]));
}

/** Staff resend: rotate the order's valid tickets and email them again. Old QR codes stop working. */
export async function resendOrderTickets(actor: UserActor, orderId: string, deps: TicketsDeps): Promise<number> {
  const ids = await withTx(actor, async (tx) => {
    const o = (await tx.query<{ status: OrderStatus }>("select status from evt.orders where id = $1", [orderId])).rows[0];
    if (!o) throw new DomainError("NOT_FOUND", "Order not found.");
    if (o.status !== "confirmed") throw new DomainError("VALIDATION_FAILED", "Only confirmed orders have tickets to send.");
    return (await tx.query<{ id: string }>("select id from evt.tickets where order_id = $1 and status = 'valid'", [orderId])).rows.map((r) => r.id);
  });
  return issueTickets(deps, ids);
}

// ---------------------------------------------------------------- door (EVT-101..105)

export type CheckInResult =
  | { result: "admitted"; attendeeFirstName: string; ticketType: string; usedAt: Date }
  | { result: "already_used"; attendeeFirstName: string; ticketType: string; usedAt: Date }
  | { result: "not_valid" };

export async function checkIn(actor: UserActor, eventId: string, by: { token: string } | { ticketId: string }): Promise<CheckInResult> {
  if (!UUID.test(eventId)) throw new DomainError("NOT_FOUND", "Event not found.");
  const hash = "token" in by ? hashTicketToken(tokenFromScan(by.token)) : null;
  const ticketId = "ticketId" in by && UUID.test(by.ticketId) ? by.ticketId : null;
  if (!hash && !ticketId) return { result: "not_valid" };
  const row = await withTx(actor, async (tx) =>
    (await tx.query<{ result: CheckInResult["result"]; used_at: Date | null; first_name: string | null; ticket_type: string | null }>(
      "select * from evt.fn_check_in($1, $2, $3)", [eventId, hash, ticketId])).rows[0]!);
  if (row.result === "not_valid") return { result: "not_valid" };
  return { result: row.result, attendeeFirstName: row.first_name ?? "", ticketType: row.ticket_type ?? "", usedAt: row.used_at! };
}

export type LookupRow = { ticketId: string; attendee: string; reference: string; ticketType: string; status: TicketStatus; usedAt: Date | null };

export async function checkInSearch(actor: UserActor, eventId: string, query: string): Promise<LookupRow[]> {
  if (!UUID.test(eventId)) return [];
  return withTx(actor, async (tx) => (await tx.query<{ ticket_id: string; attendee: string; reference: string; ticket_type: string; status: TicketStatus; used_at: Date | null }>(
    "select * from evt.fn_checkin_search($1, $2)", [eventId, query.slice(0, 80)])).rows.map((r) => ({
    ticketId: r.ticket_id, attendee: r.attendee, reference: r.reference, ticketType: r.ticket_type, status: r.status, usedAt: r.used_at })));
}

export type CheckInStats = { capacity: number; sold: number; admitted: number; lastMinute: number; types: { name: string; sold: number; admitted: number }[] };

export async function checkInStats(actor: UserActor, eventId: string): Promise<CheckInStats> {
  return withTx(actor, async (tx) => {
    const s = (await tx.query<{ s: { capacity: number; sold: number; admitted: number; last_minute: number; types: { name: string; sold: number; admitted: number }[] } }>(
      "select evt.fn_checkin_stats($1) as s", [eventId])).rows[0]!.s;
    return { capacity: s.capacity, sold: s.sold, admitted: s.admitted, lastMinute: s.last_minute, types: s.types };
  });
}

export const priceLabel = (kobo: string | bigint) => (BigInt(kobo) === 0n ? "Free" : formatNaira(BigInt(kobo)));

// ---------------------------------------------------------------- transfer (EVT-009)

/** The ticket holder passes it on. The new holder gets a fresh code by email; the link used here stops working. */
export async function transferTicket(token: string, to: { name: string; email: string }, deps: TicketsDeps): Promise<void> {
  const hash = hashTicketToken(token);
  if (!hash) throw new DomainError("NOT_FOUND", "Ticket not found.");
  const fresh = newTicketToken();
  const t = await withTx(SERVICE, async (tx) => {
    const id = (await tx.query<{ id: string }>("select evt.fn_transfer_ticket($1, $2, $3, $4) as id", [hash, to.name, to.email, fresh.hash])).rows[0]!.id;
    return (await tx.query<{ name: string; starts_at: Date; venue: string; type: string; reference: string }>(
      `select e.name, e.starts_at, e.venue, tt.name as type, o.reference from evt.tickets t join evt.events e on e.id = t.event_id
       join evt.ticket_types tt on tt.id = t.ticket_type_id join evt.orders o on o.id = t.order_id where t.id = $1`, [id])).rows[0]!;
  });
  await deps.sendEmail({
    to: to.email.trim().toLowerCase(),
    subject: `A ticket for you: ${t.name}`,
    text: `${to.name.trim()}, a ${t.type} ticket for ${t.name} was passed on to you.\n${formatDate(t.starts_at)}, ${formatTime(t.starts_at)}${t.venue ? `\n${t.venue}` : ""}\n\n` +
      `Show this at the door:\n${deps.origin}${ticketPath(fresh.token)}\n\nReference: ${t.reference}\nHerHaven Conference, ThelmaSays`,
  }).catch((e) => console.error("transfer email failed", (e as { code?: string }).code ?? "unknown"));
}

// ---------------------------------------------------------------- offline door (D-043)

export type ManifestEntry = { ticketId: string; tokenHash: string; firstName: string; ticketType: string; status: TicketStatus; usedAt: string | null };

/** The list a door phone keeps: hashes, first names, ticket types. `since` returns only what changed. */
export async function checkInManifest(actor: UserActor, eventId: string, since: Date | null): Promise<{ entries: ManifestEntry[]; at: string }> {
  if (!UUID.test(eventId)) throw new DomainError("NOT_FOUND", "Event not found.");
  return withTx(actor, async (tx) => {
    const at = (await tx.query<{ now: Date }>("select now()")).rows[0]!.now.toISOString();
    const rows = (await tx.query<{ ticket_id: string; token_hash: string; first_name: string; ticket_type: string; status: TicketStatus; used_at: Date | null }>(
      "select ticket_id, token_hash, first_name, ticket_type, status, used_at from evt.fn_checkin_manifest($1, $2)", [eventId, since])).rows;
    return { at, entries: rows.map((r) => ({ ticketId: r.ticket_id, tokenHash: r.token_hash, firstName: r.first_name, ticketType: r.ticket_type, status: r.status,
      usedAt: r.used_at?.toISOString() ?? null })) };
  });
}

export type OfflineScan = { ticketId: string; scannedAt: string };
export type OfflineResult = { ticketId: string; result: "admitted" | "already_used" | "not_valid"; usedAt: string | null };

/** Admissions made without signal. Each is settled on its own, so one bad item never blocks the rest. */
export async function syncOfflineScans(actor: UserActor, eventId: string, scans: OfflineScan[], device: string): Promise<OfflineResult[]> {
  if (!UUID.test(eventId)) throw new DomainError("NOT_FOUND", "Event not found.");
  const out: OfflineResult[] = [];
  for (const s of scans.slice(0, 200)) {
    if (!UUID.test(s.ticketId)) continue;
    const at = new Date(s.scannedAt);
    const r = await withTx(actor, async (tx) => (await tx.query<{ result: OfflineResult["result"]; used_at: Date | null }>(
      "select * from evt.fn_check_in_offline($1, $2, $3, $4)", [eventId, s.ticketId, Number.isNaN(at.getTime()) ? null : at, device.slice(0, 40)])).rows[0]!);
    out.push({ ticketId: s.ticketId, result: r.result, usedAt: r.used_at?.toISOString() ?? null });
  }
  return out;
}
