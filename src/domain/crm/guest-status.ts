import "server-only";
import { withTx } from "@/lib/db/server";
import { hashGuestToken } from "@/lib/guest-token";
import type { EnquiryStatus } from "./enquiry-status";

export type GuestEnquiryStatus = {
  reference: string;
  unitName: string;
  serviceKey: string;
  status: EnquiryStatus;
  createdAt: Date;
  preferredDate: string | null;
  timeWindow: string | null;
  area: string | null;
  linkExpiresAt: Date;
};

export type GuestBookingStatus = {
  bookingId: string;
  status: string;
  quoteId: string | null;
  quoteStatus: string | null;
  quoteVersion: number | null;
  totalKobo: bigint | null;
  depositKobo: bigint | null;
  quoteExpiresAt: Date | null;
  terms: string | null;
  lines: { kind: string; label: string; quantity: number; unitPriceKobo: string; amountKobo: string }[];
  depositInvoiceId: string | null;
  paymentStatus: string | null;
  scheduledStartAt: Date | null;
  scheduledEndAt: Date | null;
  completedAt: Date | null;
  reviewSubmitted: boolean;
  changeRequested: boolean;
};

/** The guest RPC verifies the same private enquiry token and returns no contact or address fields. */
export async function getGuestBookingStatus(reference: string, token: string | undefined): Promise<GuestBookingStatus | null> {
  const hash = hashGuestToken(token);
  if (!hash) return null;
  const row = await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{
      booking_id: string; booking_status: string; quote_id: string | null; quote_status: string | null;
      quote_version: number | null; total_kobo: string | null; deposit_kobo: string | null;
      quote_expires_at: Date | null; quote_terms: string | null; quote_lines: GuestBookingStatus["lines"];
      deposit_invoice_id: string | null; payment_status: string | null; scheduled_start_at: Date | null;
      scheduled_end_at: Date | null; completed_at: Date | null; review_submitted: boolean; change_requested: boolean;
    }>("select * from core.fn_guest_booking_status($1, $2)", [reference, hash]);
    return rows[0];
  });
  if (!row) return null;
  return {
    bookingId: row.booking_id, status: row.booking_status, quoteId: row.quote_id, quoteStatus: row.quote_status,
    quoteVersion: row.quote_version, totalKobo: row.total_kobo === null ? null : BigInt(row.total_kobo),
    depositKobo: row.deposit_kobo === null ? null : BigInt(row.deposit_kobo), quoteExpiresAt: row.quote_expires_at,
    terms: row.quote_terms, lines: row.quote_lines, depositInvoiceId: row.deposit_invoice_id,
    paymentStatus: row.payment_status, scheduledStartAt: row.scheduled_start_at, scheduledEndAt: row.scheduled_end_at,
    completedAt: row.completed_at, reviewSubmitted: row.review_submitted, changeRequested: row.change_requested,
  };
}

/** SEC-06: returns null unless the token belongs to this reference and is live. Runs as anon: RLS and the RPC decide. */
export async function getGuestEnquiryStatus(reference: string, token: string | undefined): Promise<GuestEnquiryStatus | null> {
  const hash = hashGuestToken(token);
  if (!hash || !/^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{5}$/i.test(reference)) return null;
  const row = await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{
      reference: string; unit_name: string; service_key: string; status: EnquiryStatus; created_at: Date;
      preferred_date: string | null; time_window: string | null; area: string | null; expires_at: Date;
    }>("select * from core.fn_guest_enquiry_status($1, $2)", [reference, hash]);
    return rows[0];
  });
  if (!row) return null;
  return {
    reference: row.reference, unitName: row.unit_name, serviceKey: row.service_key, status: row.status, createdAt: row.created_at,
    preferredDate: row.preferred_date, timeWindow: row.time_window, area: row.area, linkExpiresAt: row.expires_at,
  };
}
