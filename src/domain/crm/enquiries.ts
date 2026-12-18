import "server-only";
import { getActor } from "@/lib/auth/actor";
import { databaseConfigured } from "@/lib/db/server";
import { demoEnquiryRepo } from "./enquiries-demo";
import { liveEnquiryRepo } from "./enquiries-live";
import type { EnquiryRepo } from "./enquiry-types";

/**
 * Live data whenever a database is connected; the user must be signed in and RLS decides what they see.
 * Without a database (staging today) the admin shows labelled demo data (D-008).
 */
export async function getEnquiryRepo(): Promise<EnquiryRepo | { mode: "signed_out" }> {
  if (!databaseConfigured()) return demoEnquiryRepo;
  const actor = await getActor();
  if (actor.kind !== "user") return { mode: "signed_out" };
  return liveEnquiryRepo(actor);
}
