import { createHash, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { claimAndLoadPortal } from "@/domain/crm/portal";
import { checkInManifest, listEvents, reserveTickets, syncOfflineScans, saveEvent, saveTicketType, ticketByToken, transferTicket, transitionEvent } from "@/domain/evt/tickets";
import { applyAsVendor, decideVendor, getPublicVendorInfo, getVendorBoard, listMyVendorApplications, saveVendorSlot, setVendorsOpen, sweepVendors, vendorDocumentUrl } from "@/domain/evt/vendors";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";
const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, ...new Array(64).fill(32)]);
function mailbox() {
  const sent: EmailMessage[] = [];
  return { sent, deps: { sendEmail: async (m: EmailMessage) => void sent.push(m), origin } };
}

async function freeEvent(daysAhead = 20) {
  const mgr = actorOf(await createUser("events_manager", "conference", "Events Manager"));
  const unitId = (await listEvents(mgr)).units[0]!.id;
  const slug = `fair-${randomUUID().slice(0, 8)}`;
  const start = new Date(Date.now() + daysAhead * 86_400_000);
  const eventId = await saveEvent(mgr, { id: null, unitId, slug, name: "Vendor Fair", theme: "", summary: "", venue: "Hall", address: "", startsAt: start,
    endsAt: new Date(start.getTime() + 6 * 3_600_000), salesOpenAt: null, salesCloseAt: null, capacity: 100, policies: "" });
  const tt = await saveTicketType(mgr, { id: null, eventId, name: "Free entry", description: "", priceKobo: 0n, quantity: 100, perOrderLimit: 4,
    salesStartAt: null, salesEndAt: null, visibility: "public", accessCode: null, position: 0, active: true });
  await transitionEvent(mgr, eventId, "published");
  return { mgr, eventId, slug, tt };
}

describe("vendors (EVT-201..204)", () => {
  it("apply with a document, approve into a space, pay link for 72 hours, release when unpaid", async () => {
    const { mgr, eventId, slug } = await freeEvent();
    await saveVendorSlot(mgr, { id: null, eventId, name: "A1", description: "Corner", hasPower: true, feeKobo: 5_000_000n, active: true });
    expect((await getPublicVendorInfo(slug))?.open).toBe(false);
    await setVendorsOpen(mgr, eventId, true);
    expect(await getPublicVendorInfo(slug)).toMatchObject({ open: true, spacesFree: 1, fromKobo: "5000000" });

    const store = memoryStore();
    const mail = mailbox();
    const email = `ada-${randomUUID().slice(0, 6)}@example.test`;
    const r = await applyAsVendor({ eventId, contactName: "Ada Obi", email, phone: null, businessName: "Ada Bakes", category: "food", products: "Cakes",
      spaceNeeds: "Two tables", needsPower: true, documents: [{ label: "CAC certificate", bytes: pdf }], idempotencyKey: randomUUID() }, { ...mail.deps, store });
    expect(r.reference).toMatch(/^VD-[2-9A-Z]{5}$/);
    expect(mail.sent[0]?.subject).toBe(`Vendor application received (${r.reference})`);

    const board = await getVendorBoard(mgr, eventId);
    const app = board!.applications[0]!;
    expect(app).toMatchObject({ businessName: "Ada Bakes", status: "submitted", documents: [{ label: "CAC certificate" }] });
    expect(await vendorDocumentUrl(mgr, app.id, 0, store)).toMatch(/^data:application\/pdf/);
    const door = actorOf(await createUser("checkin_staff", "conference"));
    expect(await getVendorBoard(door, eventId)).toBeNull();
    expect(await vendorDocumentUrl(door, app.id, 0, store)).toBeNull();

    const decided = mailbox();
    await decideVendor(mgr, app.id, "approved", board!.slots[0]!.id, null, decided.deps);
    expect(decided.sent[0]?.text).toMatch(/Pay by .* After that the space goes to the next vendor\./);
    expect(decided.sent[0]?.text).toContain("To pay: ₦50,000");
    expect(decided.sent[0]?.text).toMatch(/\/pay\/INV-\d{4}-\d{6}\?t=/);
    expect((await getVendorBoard(mgr, eventId))!.slots[0]!.heldBy).toBe("Ada Bakes");
    expect((await getPublicVendorInfo(slug))?.spacesFree).toBe(0);

    await adminDb().query("update evt.vendor_applications set pay_by = now() - interval '1 minute' where id = $1", [app.id]);
    const swept = mailbox();
    expect((await sweepVendors(swept.deps)).released).toBeGreaterThanOrEqual(1);
    expect(swept.sent.find((m) => m.to === email)?.subject).toBe(`Your vendor space was released (${r.reference})`);
    expect((await getPublicVendorInfo(slug))?.spacesFree).toBe(1);

    const buyer = actorOf(await createUser(undefined, undefined, "Ada Obi"));
    await adminDb().query("update auth.users set email = $1 where id = $2", [email, buyer.userId]);
    await claimAndLoadPortal(buyer);
    expect(await listMyVendorApplications(buyer)).toEqual([expect.objectContaining({ reference: r.reference, status: "cancelled" })]);
  });

  it("a free space confirms straight away and can be assigned", async () => {
    const { mgr, eventId } = await freeEvent();
    await saveVendorSlot(mgr, { id: null, eventId, name: "Community table", description: "", hasPower: false, feeKobo: 0n, active: true });
    await setVendorsOpen(mgr, eventId, true);
    await applyAsVendor({ eventId, contactName: "Bisi", email: `bisi-${randomUUID().slice(0, 6)}@example.test`, phone: null, businessName: "Bisi Beads", category: "crafts",
      products: "Beads", spaceNeeds: "", needsPower: false, documents: [], idempotencyKey: randomUUID() }, { ...mailbox().deps, store: null });
    const b = (await getVendorBoard(mgr, eventId))!;
    await decideVendor(mgr, b.applications[0]!.id, "approved", b.slots[0]!.id, null, mailbox().deps);
    expect((await getVendorBoard(mgr, eventId))!.applications[0]!.status).toBe("confirmed");
    const m = mailbox();
    await decideVendor(mgr, b.applications[0]!.id, "space_assigned", null, null, m.deps);
    expect(m.sent[0]?.subject).toBe("Your vendor space: Community table");
  });
});

describe("ticket transfer (EVT-009)", () => {
  it("moves the ticket to a new name and email; the old link stops working", async () => {
    const { eventId, tt } = await freeEvent();
    const sent = mailbox();
    await reserveTickets({ eventId, buyerName: "Eka", email: `eka-${randomUUID().slice(0, 6)}@example.test`, phone: null, accessCode: null, promoCode: null,
      items: [{ ticketTypeId: tt, attendees: [{ name: "Eka Bassey", email: null }] }], idempotencyKey: randomUUID() }, sent.deps);
    const old = /\/t\/([\w-]{22})/.exec(sent.sent.find((x) => x.text.includes("Eka Bassey"))!.text)![1]!;
    const m = mailbox();
    await transferTicket(old, { name: "Fola Ade", email: "fola@example.test" }, m.deps);
    expect(await ticketByToken(old)).toBeNull();
    const fresh = /\/t\/([\w-]{22})/.exec(m.sent[0]!.text)![1]!;
    expect(m.sent[0]!.to).toBe("fola@example.test");
    expect(await ticketByToken(fresh)).toMatchObject({ attendee: "Fola Ade", status: "valid" });
    await expect(transferTicket(old, { name: "X Y", email: "x@example.test" }, mailbox().deps)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("offline door (D-043)", () => {
  it("a phone downloads hashes, admits offline, and the first sync wins", async () => {
    const { eventId, tt } = await freeEvent();
    const sent = mailbox();
    await reserveTickets({ eventId, buyerName: "Kemi", email: `kemi-${randomUUID().slice(0, 6)}@example.test`, phone: null, accessCode: null, promoCode: null,
      items: [{ ticketTypeId: tt, attendees: [{ name: "Kemi Ola", email: null }] }], idempotencyKey: randomUUID() }, sent.deps);
    const token = /\/t\/([\w-]{22})/.exec(sent.sent[0]!.text)![1]!;
    const d1 = actorOf(await createUser("checkin_staff", "conference"));
    const d2 = actorOf(await createUser("checkin_staff", "conference"));
    const m = await checkInManifest(d1, eventId, null);
    const entry = m.entries.find((e) => e.tokenHash === createHash("sha256").update(token).digest("hex"));
    expect(entry).toMatchObject({ firstName: "Kemi", status: "valid" });
    const at = new Date(Date.now() - 60_000).toISOString();
    expect(await syncOfflineScans(d1, eventId, [{ ticketId: entry!.ticketId, scannedAt: at }], "p1")).toEqual([expect.objectContaining({ result: "admitted" })]);
    expect(await syncOfflineScans(d2, eventId, [{ ticketId: entry!.ticketId, scannedAt: at }], "p2")).toEqual([expect.objectContaining({ result: "already_used" })]);
    expect((await checkInManifest(d2, eventId, new Date(m.at))).entries.map((e) => e.status)).toContain("used");
    const other = actorOf(await createUser("unit_manager", "crystal-clean"));
    await expect(checkInManifest(other, eventId, null)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
