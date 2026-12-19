import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx, type Actor, type Tx } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import { guestInvoicePath, newGuestToken } from "@/lib/guest-token";
import { formatNaira } from "@/lib/money";
import { checkReceipt } from "@/lib/receipt-file";
import type { FileStore } from "@/lib/storage";
import { formatDate, formatTime } from "@/lib/time";

/** EVT-201..204: vendor applications, a 72 hour pay window and named spaces. States and the space lock live in the database. */

const SERVICE: Actor = { kind: "service" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type VendorStatus = "submitted" | "under_review" | "approved" | "awaiting_payment" | "confirmed" | "space_assigned" | "completed" | "rejected" | "cancelled" | "refunded";
import type { VendorCategory } from "./vendor-categories";
export { CATEGORY_LABEL, VENDOR_CATEGORIES, type VendorCategory } from "./vendor-categories";
export type VendorDeps = { sendEmail: SendEmail; origin: string };

export type PublicVendorInfo = { eventId: string; name: string; slug: string; startsAt: Date; venue: string; open: boolean; spacesFree: number; fromKobo: string | null };

export async function getPublicVendorInfo(slug: string): Promise<PublicVendorInfo | null> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const j = await withTx({ kind: "anon" }, async (tx) =>
    (await tx.query<{ v: { event_id: string; name: string; slug: string; starts_at: string; venue: string; open: boolean; spaces_free: number; from_kobo: string | null } | null }>(
      "select evt.fn_public_vendor_info($1) as v", [slug])).rows[0]?.v ?? null);
  return j ? { eventId: j.event_id, name: j.name, slug: j.slug, startsAt: new Date(j.starts_at), venue: j.venue, open: j.open, spacesFree: j.spaces_free, fromKobo: j.from_kobo } : null;
}

export type VendorApplyInput = {
  eventId: string; contactName: string; email: string; phone: string | null; businessName: string; category: VendorCategory; products: string;
  spaceNeeds: string; needsPower: boolean; documents: { label: string; bytes: Uint8Array }[]; idempotencyKey: string;
};

export async function applyAsVendor(input: VendorApplyInput, deps: VendorDeps & { store: FileStore | null }): Promise<{ reference: string; replay: boolean }> {
  if (!UUID.test(input.eventId)) throw new DomainError("NOT_FOUND", "This event is not taking vendor applications.");
  const earlier = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ reference: string }>("select reference from evt.vendor_applications where idempotency_key = $1", [input.idempotencyKey])).rows[0]);
  if (earlier) return { reference: earlier.reference, replay: true };
  const docs: { path: string; label: string }[] = [];
  if (input.documents.length) {
    if (!deps.store) throw new DomainError("SERVICE_UNAVAILABLE", "File uploads are not available yet. Apply without documents, or message us.");
    const folder = crypto.randomUUID();
    for (const [i, d] of input.documents.slice(0, 2).entries()) {
      const check = checkReceipt(d.bytes);
      if (!check.ok) throw new DomainError("VALIDATION_FAILED", check.message.replace("of your receipt", ""), { [`doc${i + 1}`]: check.message });
      const path = `vendors/${folder}/doc${i + 1}.${check.kind.ext}`;
      await deps.store.put(path, d.bytes, check.kind.type);
      docs.push({ path, label: d.label.slice(0, 80) || `Document ${i + 1}` });
    }
  }
  const r = await withTx(SERVICE, async (tx) => {
    const row = (await tx.query<{ application_id: string; reference: string; created: boolean }>(
      "select * from evt.fn_apply_vendor($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)",
      [input.eventId, input.contactName, input.email, input.phone, input.businessName, input.category, input.products, input.spaceNeeds, input.needsPower,
        JSON.stringify(docs), input.idempotencyKey])).rows[0]!;
    const ev = (await tx.query<{ name: string }>("select name from evt.events where id = $1", [input.eventId])).rows[0]!;
    return { row, ev };
  });
  if (r.row.created) {
    await deps.sendEmail({
      to: input.email.trim().toLowerCase(),
      subject: `Vendor application received: ${r.row.reference}`,
      text: `Thank you for applying to sell at ${r.ev.name} as ${input.businessName.trim()}.\n\nA person reviews every application. If you are approved we email a pay link for your space; it works for 72 hours.\n\nReference: ${r.row.reference}\nHerHaven Conference, ThelmaSays`,
    }).catch((e) => console.error("vendor email failed", (e as { code?: string }).code ?? "unknown"));
  }
  return { reference: r.row.reference, replay: !r.row.created };
}

// ---------------------------------------------------------------- staff

export type VendorSlot = { id: string; name: string; description: string; hasPower: boolean; feeKobo: string; active: boolean; heldBy: string | null };
export type VendorRow = {
  id: string; reference: string; status: VendorStatus; businessName: string; contact: string | null; email: string; phone: string | null; category: VendorCategory;
  products: string; spaceNeeds: string; needsPower: boolean; documents: { label: string }[]; slotId: string | null; slotName: string | null;
  payBy: Date | null; note: string | null; createdAt: Date;
};

export async function getVendorBoard(actor: UserActor, eventId: string): Promise<{ open: boolean; slots: VendorSlot[]; applications: VendorRow[] } | null> {
  if (!UUID.test(eventId)) return null;
  return withTx(actor, async (tx) => {
    const e = (await tx.query<{ vendors_open: boolean }>("select vendors_open from evt.events where id = $1 and evt.can_manage(business_unit_id)", [eventId])).rows[0];
    if (!e) return null;
    const slots = (await tx.query<{ id: string; name: string; description: string; has_power: boolean; fee_kobo: string; active: boolean; held_by: string | null }>(
      `select s.id, s.name, s.description, s.has_power, s.fee_kobo, s.active,
         (select a.business_name from evt.vendor_applications a where a.slot_id = s.id
            and a.status in ('approved', 'awaiting_payment', 'confirmed', 'space_assigned', 'completed') limit 1) as held_by
       from evt.vendor_slots s where s.event_id = $1 order by s.position, s.name`, [eventId])).rows;
    const apps = (await tx.query<{ id: string; reference: string; status: VendorStatus; business_name: string; contact: string | null; email: string; phone: string | null;
      category: VendorCategory; products: string; space_needs: string; needs_power: boolean; documents: { label: string }[]; slot_id: string | null; slot_name: string | null;
      pay_by: Date | null; decision_note: string | null; created_at: Date }>(
      `select a.id, a.reference, a.status, a.business_name, c.full_name as contact, a.email, c.phone_e164 as phone, a.category, a.products, a.space_needs, a.needs_power,
         a.documents, a.slot_id, s.name as slot_name, a.pay_by, a.decision_note, a.created_at
       from evt.vendor_applications a left join crm.customers c on c.id = a.customer_id left join evt.vendor_slots s on s.id = a.slot_id
       where a.event_id = $1 order by a.status in ('rejected', 'cancelled', 'refunded', 'completed'), a.created_at desc`, [eventId])).rows;
    return {
      open: e.vendors_open,
      slots: slots.map((s) => ({ id: s.id, name: s.name, description: s.description, hasPower: s.has_power, feeKobo: s.fee_kobo, active: s.active, heldBy: s.held_by })),
      applications: apps.map((a) => ({ id: a.id, reference: a.reference, status: a.status, businessName: a.business_name, contact: a.contact, email: a.email, phone: a.phone,
        category: a.category, products: a.products, spaceNeeds: a.space_needs, needsPower: a.needs_power, documents: a.documents.map((d) => ({ label: d.label })),
        slotId: a.slot_id, slotName: a.slot_name, payBy: a.pay_by, note: a.decision_note, createdAt: a.created_at })),
    };
  });
}

export async function saveVendorSlot(actor: UserActor, s: { id: string | null; eventId: string; name: string; description: string; hasPower: boolean; feeKobo: bigint; active: boolean }): Promise<void> {
  await withTx(actor, (tx) => tx.query("select evt.fn_save_vendor_slot($1, $2, $3, $4, $5, $6, $7)",
    [s.id, s.eventId, s.name, s.description, s.hasPower, s.feeKobo.toString(), s.active]));
}

export async function setVendorsOpen(actor: UserActor, eventId: string, open: boolean): Promise<void> {
  await withTx(actor, (tx) => tx.query("select evt.fn_set_vendors_open($1, $2)", [eventId, open]));
}

/** A short-lived link to an uploaded document, for event managers only. Viewing is audited. */
export async function vendorDocumentUrl(actor: UserActor, id: string, index: number, store: FileStore): Promise<string | null> {
  if (!UUID.test(id) || ![0, 1].includes(index)) return null;
  const path = await withTx(actor, async (tx) => {
    const row = (await tx.query<{ path: string | null; unit: string }>(
      "select a.documents -> $2::int ->> 'path' as path, a.business_unit_id as unit from evt.vendor_applications a where a.id = $1", [id, index])).rows[0];
    if (!row?.path) return null;
    await tx.query("select audit.fn_log('vendor_application.document_viewed', 'vendor_application', $1, $2, jsonb_build_object('index', $3::int))", [id, row.unit, index]);
    return row.path;
  });
  return path ? store.signedUrl(path, 300) : null;
}

async function billAndLink(tx: Tx, id: string): Promise<string | null> {
  const invoice = (await tx.query<{ id: string | null }>("select evt.fn_bill_vendor($1) as id", [id])).rows[0]?.id;
  if (!invoice) return null;
  const { token, hash } = newGuestToken();
  await tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [invoice, hash]);
  const n = (await tx.query<{ number: string }>("select number from fin.invoices where id = $1", [invoice])).rows[0]!.number;
  return guestInvoicePath(n, token);
}

type MailFacts = { email: string; reference: string; business_name: string; event: string; starts_at: Date; slot: string | null; fee_kobo: string | null; pay_by: Date | null; status: VendorStatus; decision_note: string | null };
const facts = async (tx: Tx, id: string) => (await tx.query<MailFacts>(
  `select a.email, a.reference, a.business_name, e.name as event, e.starts_at, s.name as slot, s.fee_kobo, a.pay_by, a.status, a.decision_note
   from evt.vendor_applications a join evt.events e on e.id = a.event_id left join evt.vendor_slots s on s.id = a.slot_id where a.id = $1`, [id])).rows[0]!;

function vendorEmail(f: MailFacts, pay: string | null): { subject: string; text: string } | null {
  const sign = `\n\nReference: ${f.reference}\nHerHaven Conference, ThelmaSays`;
  if (f.status === "awaiting_payment" && pay) {
    return { subject: `Your vendor space is approved: ${f.reference}`, text: `Good news: ${f.business_name} is approved to sell at ${f.event}, in space ${f.slot}.\n\n` +
      `Pay ${formatNaira(BigInt(f.fee_kobo ?? "0"))} by ${f.pay_by ? `${formatDate(f.pay_by)} at ${formatTime(f.pay_by)}` : "the deadline"} to keep the space. After that it goes to the next vendor.\n` +
      `Pay by bank transfer and upload your receipt here:\n${pay}${sign}` };
  }
  if (f.status === "confirmed") return { subject: `Your vendor space is confirmed: ${f.reference}`, text: `${f.business_name} is confirmed for ${f.event}${f.slot ? `, space ${f.slot}` : ""}. We will send set-up times before the day.${sign}` };
  if (f.status === "space_assigned") return { subject: `Your vendor space: ${f.slot}`, text: `${f.business_name} is in space ${f.slot} at ${f.event}, ${formatDate(f.starts_at)}. We will send set-up times before the day.${sign}` };
  if (f.status === "rejected") return { subject: `An update on your vendor application: ${f.reference}`, text: `Thank you for applying to sell at ${f.event}. We are not able to offer ${f.business_name} a space this time.${sign}` };
  if (f.status === "cancelled") return { subject: `Your vendor space was released: ${f.reference}`, text: `The space held for ${f.business_name} at ${f.event} was released.${f.decision_note ? ` ${f.decision_note}` : ""} Reply to this email if you think this is a mistake.${sign}` };
  return null;
}

/** EVT-202..204. Approving holds the space, then a system step bills its fee and emails a 72 hour pay link. */
export async function decideVendor(actor: UserActor, id: string, to: VendorStatus, slotId: string | null, note: string | null, deps: VendorDeps): Promise<void> {
  if (!UUID.test(id)) throw new DomainError("NOT_FOUND", "Application not found.");
  await withTx(actor, (tx) => tx.query("select evt.fn_decide_vendor($1, $2, $3, $4)", [id, to, slotId, note]));
  const sent = await withTx(SERVICE, async (tx) => {
    const pay = to === "approved" ? await billAndLink(tx, id) : null;
    if (to === "cancelled") {
      const inv = (await tx.query<{ invoice_id: string | null }>("select invoice_id from evt.vendor_applications where id = $1", [id])).rows[0]?.invoice_id;
      if (inv) await tx.query(`select fin.fn_void_invoice($1, 'Vendor application cancelled') from fin.invoices i where i.id = $1 and i.status = 'issued'
        and not exists (select 1 from fin.payment_allocations pa where pa.invoice_id = i.id)`, [inv]);
    }
    return { f: await facts(tx, id), pay };
  });
  const mail = vendorEmail(sent.f, sent.pay ? `${deps.origin}${sent.pay}` : null);
  if (mail) await deps.sendEmail({ to: sent.f.email, ...mail }).catch((e) => console.error("vendor email failed", (e as { code?: string }).code ?? "unknown"));
}

/** Cron: release unpaid spaces after 72 hours and bill approvals that missed their billing step. */
export async function sweepVendors(deps: VendorDeps): Promise<{ released: number; billed: number }> {
  const rows = await withTx(SERVICE, async (tx) => (await tx.query<{ application_id: string; outcome: "released" | "unbilled" }>("select * from evt.fn_sweep_vendors()")).rows);
  const out = { released: 0, billed: 0 };
  for (const r of rows) {
    const sent = await withTx(SERVICE, async (tx) => {
      const pay = r.outcome === "unbilled" ? await billAndLink(tx, r.application_id) : null;
      return { f: await facts(tx, r.application_id), pay };
    });
    if (r.outcome === "released") out.released++;
    else out.billed++;
    const mail = vendorEmail(sent.f, sent.pay ? `${deps.origin}${sent.pay}` : null);
    if (mail) await deps.sendEmail({ to: sent.f.email, ...mail }).catch(() => {});
  }
  return out;
}

// ---------------------------------------------------------------- portal

export type MyVendorApplication = { id: string; reference: string; status: VendorStatus; event: string; startsAt: Date; businessName: string; space: string | null; payBy: Date | null; invoiceId: string | null };

export async function listMyVendorApplications(actor: UserActor): Promise<MyVendorApplication[]> {
  const rows = await withTx(actor, async (tx) => (await tx.query<{ v: { id: string; reference: string; status: VendorStatus; event: string; starts_at: string; business_name: string;
    space: string | null; pay_by: string | null; invoice_id: string | null }[] }>("select crm.fn_my_vendor_applications() as v")).rows[0]!.v);
  return rows.map((r) => ({ id: r.id, reference: r.reference, status: r.status, event: r.event, startsAt: new Date(r.starts_at), businessName: r.business_name,
    space: r.space, payBy: r.pay_by ? new Date(r.pay_by) : null, invoiceId: r.invoice_id }));
}
