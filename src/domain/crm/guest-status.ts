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
