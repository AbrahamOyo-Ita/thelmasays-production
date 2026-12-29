import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { claimAndLoadPortal } from "@/domain/crm/portal";
import {
  cancelOrder, checkIn, checkInSearch, checkInStats, getEvent, getPublicEvent, issueTickets, listEvents, listMyOrders, listPublicEvents, orderForInvoice,
  reserveTickets, resendMyTickets, saveEvent, savePromoCode, saveTicketType, sweepTickets, ticketByToken, tokenFromScan, transitionEvent,
} from "@/domain/evt/tickets";
import { approveTransfer, getGuestInvoice, submitTransfer } from "@/domain/fin/bank-transfers";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";
const actorOf = (u: { id: string; email: string }, aal: "aal1" | "aal2" = "aal1"): UserActor => ({ ...(userActor(u, aal) as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const inDays = (n: number, h = 10) => { const d = new Date(Date.now() + n * 86_400_000); d.setUTCHours(h - 1, 0, 0, 0); return d; };

function mailbox() {
  const sent: EmailMessage[] = [];
  return { sent, deps: { sendEmail: async (m: EmailMessage) => void sent.push(m), origin } };
}

async function setUp(capacity = 100) {
  const mgr = actorOf(await createUser("events_manager", "conference", "Events Manager"));
  const { units } = await listEvents(mgr);
  const unitId = units.find((u) => u.name === "HerHaven Conference")!.id;
  const slug = `summit-${randomUUID().slice(0, 8)}`;
  const eventId = await saveEvent(mgr, { id: null, unitId, slug, name: "HerHaven Summit", theme: "Rise", summary: "A day of talks.", venue: "Hall A", address: "Calabar",
    startsAt: inDays(30), endsAt: inDays(30, 18), salesOpenAt: null, salesCloseAt: null, capacity, policies: "Tickets are non-transferable." });
  const std = await saveTicketType(mgr, { id: null, eventId, name: "Standard", description: "Full day", priceKobo: 2_500_000n, quantity: 50, perOrderLimit: 4,
    salesStartAt: null, salesEndAt: null, visibility: "public", accessCode: null, position: 0, active: true });
  return { mgr, eventId, slug, std };
}

describe("conference tickets (EVT-001..009)", () => {
  it("hold, pay by transfer, confirm, send QR tickets, admit once at the door", async () => {
    const { mgr, eventId, slug, std } = await setUp();
    await savePromoCode(mgr, { eventId, code: "EARLY", kind: "fixed", amount: 500_000n, maxUses: 5 });
    await transitionEvent(mgr, eventId, "published");
    expect((await listPublicEvents()).find((e) => e.slug === slug)).toMatchObject({ fromKobo: "2500000", onSale: true, soldOut: false });
    const pub = await getPublicEvent(slug);
    expect(pub?.ticketTypes).toEqual([expect.objectContaining({ id: std, priceKobo: "2500000", left: 50 })]);

    const email = `ada-${randomUUID().slice(0, 6)}@example.test`;
    const mail = mailbox();
    const r = await reserveTickets({ eventId, buyerName: "Ada Obi", email, phone: null, accessCode: null, promoCode: "early",
      items: [{ ticketTypeId: std, attendees: [{ name: "Ada Obi", email: null }, { name: "Bisi Ade", email: "bisi@example.test" }] }], idempotencyKey: randomUUID() }, mail.deps);
    expect(r).toMatchObject({ status: "reserved", totalKobo: "4500000", replay: false });
    expect(r.reference).toMatch(/^TK-[2-9A-Z]{5}$/);
    expect(r.expiresAt!.getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(mail.sent[0]).toMatchObject({ to: email, subject: `Your tickets are held (${r.reference})` });

    const url = new URL(r.payPath!, origin);
    const number = url.pathname.split("/").pop()!;
    const inv = await getGuestInvoice(number, url.searchParams.get("t")!);
    expect(inv).toMatchObject({ outstandingKobo: "4500000", unitName: "HerHaven Conference" });
    expect(await orderForInvoice(inv!.invoiceId)).toMatchObject({ status: "reserved", reference: r.reference, tickets: 2 });

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(3)]);
    const t = await submitTransfer({ number, token: url.searchParams.get("t")!, file: jpg, claimedKobo: null, paidOn: null, payerName: null, idempotencyKey: randomUUID() },
      { store: memoryStore(), sendEmail: async () => {}, origin });
    expect((await orderForInvoice(inv!.invoiceId))?.status).toBe("awaiting_review");
    const owner = actorOf(await createUser("owner"), "aal2");
    const transferId = (await adminDb().query<{ id: string }>("select id from fin.bank_transfers where reference = $1", [t.reference])).rows[0]!.id;
    await approveTransfer(owner, { id: transferId, receivedKobo: 4_500_000n, receivedOn: new Date().toISOString().slice(0, 10), bankReference: null, note: null }, { sendEmail: async () => {}, origin });
    expect((await orderForInvoice(inv!.invoiceId))?.status).toBe("confirmed");

    // Tickets go out: one email to the buyer with both links, one to the second attendee.
    const issued = mailbox();
    expect(await issueTickets(issued.deps)).toBeGreaterThanOrEqual(2);
    const buyerMail = issued.sent.find((m) => m.to === email)!;
    expect(buyerMail.subject).toBe("Your 2 tickets: HerHaven Summit");
    const links = [...buyerMail.text.matchAll(/https:\/\/staging\.example\.test\/t\/([\w-]{22})/g)].map((m) => m[1]!);
    expect(links).toHaveLength(2);
    expect(issued.sent.some((m) => m.to === "bisi@example.test" && m.text.includes("Bisi Ade"))).toBe(true);
    expect(await ticketByToken(links[0]!)).toMatchObject({ status: "valid", event: "HerHaven Summit", reference: r.reference });
    const stored = await adminDb().query<{ n: string }>("select count(*) as n from evt.tickets where token_hash is not null and order_id = (select id from evt.orders where reference = $1)", [r.reference]);
    expect(stored.rows[0]!.n).toBe("2");

    // The door: two phones scan the same code at once. Exactly one admits.
    const door = actorOf(await createUser("checkin_staff", "conference", "Door"));
    const scans = await Promise.all([checkIn(door, eventId, { token: `${origin}/t/${links[0]}` }), checkIn(door, eventId, { token: links[0]! })]);
    expect(scans.map((s) => s.result).sort()).toEqual(["admitted", "already_used"]);
    expect(scans.find((s) => s.result === "admitted")).toMatchObject({ attendeeFirstName: expect.stringMatching(/^(Ada|Bisi)$/), ticketType: "Standard" });
    expect((await checkIn(door, eventId, { token: "not-a-ticket" })).result).toBe("not_valid");
    expect(tokenFromScan("https://evil.test/x")).toBeNull();
    const found = await checkInSearch(door, eventId, "bisi");
    expect(found).toHaveLength(1);
    expect(await checkInStats(door, eventId)).toMatchObject({ sold: 2, admitted: 1 });
    expect(await getEvent(door, eventId)).toMatchObject({ canManage: false, orders: [] });

    // Another business cannot run this door.
    const other = actorOf(await createUser("unit_manager", "crystal-clean"));
    await expect(checkIn(other, eventId, { token: links[1]! })).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Resend from the account rotates the links: the old QR stops working.
    const buyer = actorOf(await createUser(undefined, undefined, "Ada Obi"));
    await adminDb().query("update auth.users set email = $1 where id = $2", [email, buyer.userId]);
    await claimAndLoadPortal(buyer);
    const mine = await listMyOrders(buyer);
    expect(mine).toEqual([expect.objectContaining({ reference: r.reference, status: "confirmed", tickets: 2 })]);
    const resent = mailbox();
    expect(await resendMyTickets(buyer, mine[0]!.id, resent.deps)).toBe(1);
    expect(await ticketByToken(links[1]!)).toBeNull();

    // A used ticket blocks cancelling the order.
    const detail = await getEvent(mgr, eventId);
    await expect(cancelOrder(mgr, detail!.orders[0]!.id, "Asked to cancel")).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("free tickets skip payment; holds expire and stock returns", async () => {
    const { mgr, eventId, slug } = await setUp(3);
    const free = await saveTicketType(mgr, { id: null, eventId, name: "Community", description: "", priceKobo: 0n, quantity: 3, perOrderLimit: 2,
      salesStartAt: null, salesEndAt: null, visibility: "code", accessCode: "Sisters", position: 1, active: true });
    await transitionEvent(mgr, eventId, "published");
    expect((await getPublicEvent(slug))?.ticketTypes.some((t) => t.id === free)).toBe(false);
    expect((await getPublicEvent(slug, "SISTERS"))?.ticketTypes.find((t) => t.id === free)).toMatchObject({ priceKobo: "0", codeOnly: true });

    const mail = mailbox();
    const f = await reserveTickets({ eventId, buyerName: "Funmi Bello", email: "funmi@example.test", phone: null, accessCode: "sisters", promoCode: null,
      items: [{ ticketTypeId: free, attendees: [{ name: "Funmi Bello", email: null }] }], idempotencyKey: randomUUID() }, mail.deps);
    expect(f).toMatchObject({ status: "confirmed", payPath: null, totalKobo: "0" });
    expect(mail.sent.find((m) => m.to === "funmi@example.test")?.text).toMatch(/\/t\/[\w-]{22}/);

    const key = randomUUID();
    const held = await reserveTickets({ eventId, buyerName: "Kemi", email: "kemi@example.test", phone: null, accessCode: "sisters", promoCode: null,
      items: [{ ticketTypeId: free, attendees: [{ name: "Kemi", email: null }, { name: "Lara", email: null }] }], idempotencyKey: key }, mailbox().deps);
    expect(held.status).toBe("confirmed");
    await expect(reserveTickets({ eventId, buyerName: "Late", email: "late@example.test", phone: null, accessCode: "sisters", promoCode: null,
      items: [{ ticketTypeId: free, attendees: [{ name: "Late", email: null }] }], idempotencyKey: randomUUID() }, mailbox().deps)).rejects.toMatchObject({ code: "INVENTORY_EXHAUSTED" });
    expect((await reserveTickets({ eventId, buyerName: "Kemi", email: "kemi@example.test", phone: null, accessCode: "sisters", promoCode: null,
      items: [], idempotencyKey: key }, mailbox().deps)).replay).toBe(true);

    // A paid hold on another event that runs out.
    const second = await setUp(10);
    await transitionEvent(second.mgr, second.eventId, "published");
    const p = await reserveTickets({ eventId: second.eventId, buyerName: "Nkem", email: "nkem@example.test", phone: null, accessCode: null, promoCode: null,
      items: [{ ticketTypeId: second.std, attendees: [{ name: "Nkem", email: null }] }], idempotencyKey: randomUUID() }, mailbox().deps);
    expect((await getPublicEvent(second.slug))?.eventLeft).toBe(9);
    await adminDb().query("update evt.orders set expires_at = now() - interval '1 minute' where reference = $1", [p.reference]);
    expect((await sweepTickets(mailbox().deps)).expired).toBeGreaterThanOrEqual(1);
    expect((await getPublicEvent(second.slug))?.eventLeft).toBe(10);
    const invoice = await adminDb().query<{ status: string }>("select i.status from fin.invoices i join evt.orders o on o.invoice_id = i.id where o.reference = $1", [p.reference]);
    expect(invoice.rows[0]!.status).toBe("issued");
  });
});
