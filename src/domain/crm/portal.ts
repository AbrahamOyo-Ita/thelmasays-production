import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";
import { guestInvoicePath, newGuestToken } from "@/lib/guest-token";

/** FND-ID-03 and the customer portal. Every read goes through crm.fn_my_portal (verified email only). */

export type PortalEnquiry = { reference: string; unit: string; service: string; status: string; createdAt: string };
export type PortalRegistration = {
  reference: string; status: string; holdExpiresAt: string | null; cohort: string; programme: string; startsOn: string; endsOn: string; location: string; invoiceId: string | null; certificate: string | null;
};
export type PortalInvoice = { id: string; number: string; unit: string; description: string; totalKobo: string; outstandingKobo: string; paymentStatus: string; issuedAt: string };
export type Portal = { name: string | null; enquiries: PortalEnquiry[]; registrations: PortalRegistration[]; invoices: PortalInvoice[] };

type Raw = {
  name: string | null;
  enquiries: { reference: string; unit: string; service: string; status: string; created_at: string }[];
  registrations: { reference: string; status: string; hold_expires_at: string | null; cohort: string; programme: string; starts_on: string; ends_on: string; location: string; invoice_id: string | null; certificate?: string | null }[];
  invoices: { id: string; number: string; unit: string; description: string; total_kobo: string; outstanding_kobo: string; payment_status: string; issued_at: string }[];
};

/** Claim on every visit: cheap, idempotent, and picks up records made as a guest since last time. */
export async function claimAndLoadPortal(actor: UserActor): Promise<Portal> {
  return withTx(actor, async (tx) => {
    await tx.query("select crm.fn_claim_my_records()");
    const raw = (await tx.query<{ p: Raw }>("select crm.fn_my_portal() as p")).rows[0]!.p;
    return {
      name: raw.name,
      enquiries: raw.enquiries.map((e) => ({ reference: e.reference, unit: e.unit, service: e.service, status: e.status, createdAt: e.created_at })),
      registrations: raw.registrations.map((r) => ({
        reference: r.reference, status: r.status, holdExpiresAt: r.hold_expires_at, cohort: r.cohort, programme: r.programme, startsOn: r.starts_on,
        endsOn: r.ends_on, location: r.location, invoiceId: r.invoice_id, certificate: r.certificate ?? null,
      })),
      invoices: raw.invoices.map((i) => ({
        id: i.id, number: i.number, unit: i.unit, description: i.description, totalKobo: i.total_kobo, outstandingKobo: i.outstanding_kobo,
        paymentStatus: i.payment_status, issuedAt: i.issued_at,
      })),
    };
  });
}

/** "Pay now": a fresh pay link for the person's own invoice. */
export async function payLinkForMyInvoice(actor: UserActor, invoiceId: string): Promise<string> {
  const { token, hash } = newGuestToken();
  const number = await withTx(actor, async (tx) => (await tx.query<{ n: string }>("select fin.fn_my_invoice_link($1, $2) as n", [invoiceId, hash])).rows[0]!.n);
  return guestInvoicePath(number, token);
}
