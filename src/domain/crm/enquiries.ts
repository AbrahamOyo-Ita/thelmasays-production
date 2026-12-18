import "server-only";
import { getStaffSession } from "@/lib/auth/staff";
import { demoEnquiryRepo } from "./enquiries-demo";
import { liveEnquiryRepo } from "./enquiries-live";
import type { EnquiryRepo } from "./enquiry-types";

/**
 * Live data for signed-in staff who passed the admin gate (including MFA); RLS then decides what they see.
 * Before auth is connected (staging today) the admin shows labelled demo data (D-008).
 * Server actions call this too, so they cannot bypass the gate.
 */
export async function getEnquiryRepo(): Promise<EnquiryRepo | { mode: "signed_out" }> {
  const session = await getStaffSession();
  if (session.mode === "demo") return demoEnquiryRepo;
  if (session.mode !== "live") return { mode: "signed_out" };
  return liveEnquiryRepo(session.actor);
}
