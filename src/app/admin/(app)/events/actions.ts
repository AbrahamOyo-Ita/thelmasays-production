"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import {
  cancelOrder, checkIn, checkInManifest, checkInSearch, checkInStats, resendOrderTickets, saveEvent, savePromoCode, saveTicketType, setTicketStyle, syncOfflineScans, transitionEvent,
  type CheckInResult, type CheckInStats, type LookupRow, type ManifestEntry, type OfflineResult, type OfflineScan,
} from "@/domain/evt/tickets";
import { decideVendor, saveVendorSlot, setVendorsOpen } from "@/domain/evt/vendors";
import { kickNotifications } from "@/domain/ntf/kick";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import { emailConfigured, sendEmail } from "@/lib/email";
import { TICKET_STYLES } from "@/lib/email-template";
import { parseNairaInput } from "@/lib/money";

export type EventsState = { ok: boolean; message: string; fields?: Record<string, string>; id?: string } | null;

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}
const fail = (message: string, fields?: Record<string, string>): EventsState => ({ ok: false, message, fields });
const NOT_STAFF = "Sign in with a staff account first.";
const CHECK = "Check the highlighted fields.";
const fieldErrors = (issues: { path: PropertyKey[]; message: string }[]) => Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));
async function deps() {
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin };
}
/** datetime-local in Lagos (UTC+1, no daylight saving) to an instant. */
const lagos = (v: string) => (v ? new Date(`${v}:00+01:00`) : null);
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time.");
const optionalDateTime = z.union([z.literal(""), localDateTime]);

const eventInput = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  unitId: z.uuid(),
  name: z.string().trim().min(3, "Give the event a name of at least 3 characters.").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase words joined by hyphens, like summit-2027.").min(3).max(80),
  theme: z.string().trim().max(200),
  summary: z.string().trim().max(1000, "Keep the summary under 1,000 characters."),
  venue: z.string().trim().max(200),
  address: z.string().trim().max(300),
  startsAt: localDateTime,
  endsAt: localDateTime,
  salesOpenAt: optionalDateTime,
  salesCloseAt: optionalDateTime,
  capacity: z.coerce.number({ error: "Enter a number." }).int().min(1, "At least 1 place.").max(100000),
  policies: z.string().trim().max(3000),
  entry: z.enum(["free", "paid"]).optional(),
  ticketStyle: z.enum(TICKET_STYLES as unknown as [string, ...string[]], { error: "Choose a ticket style." }).optional(),
  currentStyle: z.string().optional(),
});

/** EVT-001 */
export async function saveEventAction(_: EventsState, form: FormData): Promise<EventsState> {
  const parsed = eventInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(CHECK, fieldErrors(parsed.error.issues));
  const d = parsed.data;
  if (d.endsAt <= d.startsAt) return fail(CHECK, { endsAt: "The event must end after it starts." });
  if (d.salesOpenAt && d.salesCloseAt && d.salesCloseAt <= d.salesOpenAt) return fail(CHECK, { salesCloseAt: "Sales must close after they open." });
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    const id = await saveEvent(actor, {
      id: d.id || null, unitId: d.unitId, slug: d.slug, name: d.name, theme: d.theme, summary: d.summary, venue: d.venue, address: d.address,
      startsAt: lagos(d.startsAt)!, endsAt: lagos(d.endsAt)!, salesOpenAt: lagos(d.salesOpenAt), salesCloseAt: lagos(d.salesCloseAt), capacity: d.capacity, policies: d.policies,
    });
    // D-077: only a real change is written, so the audit log shows style changes and nothing else.
    if (d.ticketStyle && d.ticketStyle !== (d.currentStyle || "signature")) await setTicketStyle(actor, id, d.ticketStyle as (typeof TICKET_STYLES)[number]);
    // A free event gets its one free ticket type straight away, so it is ready to publish.
    if (!d.id && d.entry === "free") {
      await saveTicketType(actor, { id: null, eventId: id, name: "Free entry", description: "Registration required", priceKobo: 0n, quantity: d.capacity,
        perOrderLimit: 4, salesStartAt: null, salesEndAt: null, visibility: "public", accessCode: null, position: 0, active: true });
    }
    revalidatePath("/admin/events");
    revalidatePath(`/admin/events/${id}`);
    const created = d.entry === "free" ? "Free event created as a draft with a Free entry ticket. Publish when ready." : "Event created as a draft. Add ticket types, then publish.";
    return { ok: true, message: d.id ? "Event saved." : created, id };
  } catch (e) {
    const err = fromDatabaseError(e);
    return fail(/unique|duplicate/i.test(err.message) ? "That web address is taken. Choose another." : err.message);
  }
}

export async function eventStatusAction(_: EventsState, form: FormData): Promise<EventsState> {
  const id = z.uuid().safeParse(form.get("id"));
  const to = z.enum(["draft", "published", "cancelled", "completed"]).safeParse(form.get("to"));
  if (!id.success || !to.success) return fail("Choose a status.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await transitionEvent(actor, id.data, to.data);
    revalidatePath("/admin/events");
    revalidatePath(`/admin/events/${id.data}`);
    revalidatePath("/herhaven/conference");
    return { ok: true, message: { draft: "Back to draft. It is hidden from the public.", published: "Published. Tickets are on sale.", cancelled: "Event cancelled.", completed: "Marked as completed." }[to.data] };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

const ticketTypeInput = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  eventId: z.uuid(),
  name: z.string().trim().min(2, "Name the ticket, like Standard or VIP.").max(80),
  description: z.string().trim().max(300),
  price: z.string().trim(),
  quantity: z.coerce.number({ error: "Enter a number." }).int().min(0).max(100000),
  perOrderLimit: z.coerce.number({ error: "Enter a number." }).int().min(1, "At least 1.").max(20, "Up to 20."),
  salesStartAt: optionalDateTime,
  salesEndAt: optionalDateTime,
  visibility: z.enum(["public", "code"]),
  accessCode: z.string().trim().max(64),
  position: z.coerce.number().int().min(0).max(99).default(0),
  active: z.enum(["on"]).optional(),
});

/** EVT-002: prices in naira on the form, kobo everywhere else. */
export async function saveTicketTypeAction(_: EventsState, form: FormData): Promise<EventsState> {
  const parsed = ticketTypeInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(CHECK, fieldErrors(parsed.error.issues));
  const d = parsed.data;
  const priceKobo = d.price === "" || d.price === "0" ? 0n : parseNairaInput(d.price);
  if (priceKobo === null) return fail(CHECK, { price: "Enter the price in naira, like 25,000, or 0 for free." });
  if (d.visibility === "code" && !d.id && d.accessCode.length < 4) return fail(CHECK, { accessCode: "Set a code of at least 4 characters." });
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await saveTicketType(actor, {
      id: d.id || null, eventId: d.eventId, name: d.name, description: d.description, priceKobo, quantity: d.quantity, perOrderLimit: d.perOrderLimit,
      salesStartAt: lagos(d.salesStartAt), salesEndAt: lagos(d.salesEndAt), visibility: d.visibility, accessCode: d.accessCode || null,
      position: d.position, active: d.id ? d.active === "on" : true,
    });
    revalidatePath(`/admin/events/${d.eventId}`);
    return { ok: true, message: d.id ? "Ticket type saved." : "Ticket type added." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

const promoInput = z.object({
  eventId: z.uuid(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,24}$/, "3 to 24 letters, numbers or hyphens."),
  kind: z.enum(["fixed", "percent"]),
  amount: z.string().trim().min(1, "Enter an amount."),
  maxUses: z.union([z.literal(""), z.coerce.number().int().min(1).max(100000)]),
});

/** EVT-008 */
export async function savePromoAction(_: EventsState, form: FormData): Promise<EventsState> {
  const parsed = promoInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(CHECK, fieldErrors(parsed.error.issues));
  const d = parsed.data;
  let amount: bigint | null;
  if (d.kind === "percent") {
    const n = Number(d.amount.replace("%", ""));
    amount = Number.isInteger(n) && n >= 1 && n <= 100 ? BigInt(n) : null;
    if (amount === null) return fail(CHECK, { amount: "A whole percentage from 1 to 100." });
  } else {
    amount = parseNairaInput(d.amount);
    if (!amount) return fail(CHECK, { amount: "Enter the discount in naira, like 5,000." });
  }
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await savePromoCode(actor, { eventId: d.eventId, code: d.code, kind: d.kind, amount, maxUses: d.maxUses === "" ? null : d.maxUses });
    revalidatePath(`/admin/events/${d.eventId}`);
    return { ok: true, message: `Code ${d.code} is live.` };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function cancelOrderAction(_: EventsState, form: FormData): Promise<EventsState> {
  const id = z.uuid().safeParse(form.get("id"));
  const eventId = z.uuid().safeParse(form.get("eventId"));
  const reason = z.string().trim().min(3, "Say why, for the record.").max(500).safeParse(form.get("reason"));
  if (!id.success || !eventId.success) return fail("Order not found.");
  if (!reason.success) return fail("Say why, for the record.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await cancelOrder(actor, id.data, reason.data);
    revalidatePath(`/admin/events/${eventId.data}`);
    return { ok: true, message: "Order cancelled. Its tickets no longer work. Refund any payment from Finance." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function resendTicketsAction(_: EventsState, form: FormData): Promise<EventsState> {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return fail("Order not found.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    const n = await resendOrderTickets(actor, id.data, await deps());
    return { ok: true, message: n ? `Sent ${n} ${n === 1 ? "ticket" : "tickets"} again. Earlier QR codes no longer work.` : "No valid tickets to send." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

// ---------------------------------------------------------------- door (EVT-101..105)

export type ScanOutcome = (CheckInResult & { ok: true }) | { ok: false; message: string };

export async function checkInAction(eventId: string, by: { token: string } | { ticketId: string }): Promise<ScanOutcome> {
  const actor = await live();
  if (!actor) return { ok: false, message: NOT_STAFF };
  try {
    return { ok: true, ...(await checkIn(actor, eventId, by)) };
  } catch (e) {
    return { ok: false, message: fromDatabaseError(e).message };
  }
}

export async function lookupAction(eventId: string, query: string): Promise<LookupRow[]> {
  const actor = await live();
  if (!actor) return [];
  return checkInSearch(actor, eventId, query).catch(() => []);
}

export async function statsAction(eventId: string): Promise<CheckInStats | null> {
  const actor = await live();
  if (!actor) return null;
  return checkInStats(actor, eventId).catch(() => null);
}

// ---------------------------------------------------------------- vendors (EVT-201..204)

const slotInput = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  eventId: z.uuid(),
  name: z.string().trim().min(1, "Name the space, like A1 or Stall 4.").max(60),
  description: z.string().trim().max(200),
  fee: z.string().trim(),
  hasPower: z.enum(["on"]).optional(),
  active: z.enum(["on"]).optional(),
});

export async function saveSlotAction(_: EventsState, form: FormData): Promise<EventsState> {
  const parsed = slotInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(CHECK, fieldErrors(parsed.error.issues));
  const d = parsed.data;
  const feeKobo = d.fee === "" || d.fee === "0" ? 0n : parseNairaInput(d.fee);
  if (feeKobo === null) return fail(CHECK, { fee: "Enter the fee in naira, like 50,000, or 0 for free." });
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await saveVendorSlot(actor, { id: d.id || null, eventId: d.eventId, name: d.name, description: d.description, hasPower: d.hasPower === "on", feeKobo,
      active: d.id ? d.active === "on" : true });
    revalidatePath(`/admin/events/${d.eventId}/vendors`);
    return { ok: true, message: d.id ? "Space saved." : `Space ${d.name} added.` };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function vendorsOpenAction(form: FormData): Promise<void> {
  const id = z.uuid().safeParse(form.get("eventId"));
  const actor = await live();
  if (!id.success || !actor) return;
  await setVendorsOpen(actor, id.data, form.get("open") === "1").catch(() => {});
  revalidatePath(`/admin/events/${id.data}/vendors`);
}

const VENDOR_DONE: Record<string, string> = {
  under_review: "Marked as under review.",
  approved: "Approved. The space is held and the pay link is on its way.",
  rejected: "Declined. We emailed them.",
  space_assigned: "Space assigned. We emailed them.",
  completed: "Marked as completed.",
  cancelled: "Cancelled. The space is free again.",
  refunded: "Marked as refunded. The space is free again.",
};

export async function decideVendorAction(_: EventsState, form: FormData): Promise<EventsState> {
  const id = z.uuid().safeParse(form.get("id"));
  const eventId = z.uuid().safeParse(form.get("eventId"));
  const to = z.enum(["under_review", "approved", "rejected", "space_assigned", "completed", "cancelled", "refunded"]).safeParse(form.get("to"));
  const slot = z.union([z.literal(""), z.uuid()]).safeParse(form.get("slotId") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  if (!id.success || !eventId.success || !to.success || !slot.success) return fail("Choose what to do.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await decideVendor(actor, id.data, to.data, slot.data || null, note || null, await deps());
    kickNotifications();
    revalidatePath(`/admin/events/${eventId.data}/vendors`);
    return { ok: true, message: VENDOR_DONE[to.data]! };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

// ---------------------------------------------------------------- offline door (D-043)

export async function manifestAction(eventId: string, since: string | null): Promise<{ entries: ManifestEntry[]; at: string } | null> {
  const actor = await live();
  if (!actor) return null;
  return checkInManifest(actor, eventId, since ? new Date(since) : null).catch(() => null);
}

export async function syncAction(eventId: string, scans: OfflineScan[], device: string): Promise<OfflineResult[] | null> {
  const actor = await live();
  if (!actor) return null;
  return syncOfflineScans(actor, eventId, scans, device).catch(() => null);
}
