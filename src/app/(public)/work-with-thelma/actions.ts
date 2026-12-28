"use server";

import { engagementRequestSchema } from "@/domain/ops/engagement-request";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { fromDatabaseError } from "@/lib/db/errors";
import { makeReference } from "@/lib/reference";
import { guestStatusPath, newGuestToken } from "@/lib/guest-token";
import { emailConfigured, sendEmail } from "@/lib/email";
import { absoluteUrl } from "@/lib/site";
import { engagementRequestReceived, sendConfirmation } from "@/domain/ntf/confirmations";

const demoSeen = new Map<string, string>();

export async function submitEngagementRequest(input: unknown): Promise<
  { ok: true; reference: string; demo: boolean; statusPath?: string } | { ok: false; message: string; fields?: Record<string, string> }
> {
  const parsed = engagementRequestSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: "Check the event details and try again.", fields };
  }
  const value = parsed.data;
  if (!databaseConfigured() && demoAllowed()) {
    const reference = demoSeen.get(value.idempotencyKey) ?? makeReference("EN");
    demoSeen.set(value.idempotencyKey, reference);
    if (demoSeen.size > 5000) demoSeen.delete(demoSeen.keys().next().value as string);
    return { ok: true, reference, demo: true };
  }
  try {
    const { token, hash } = newGuestToken();
    const { reference, created } = await withTx({ kind: "service" }, async (tx) => {
      const details = { organiser: value.organiser, organisation: value.organisation, eventName: value.eventName,
        eventType: value.eventType, startsAt: value.startsAt, endsAt: value.endsAt, venue: value.venue,
        city: value.city, audienceSize: value.audienceSize, budgetRange: value.budgetRange,
        recordingPermission: value.recordingPermission, travelRequired: value.travelRequired,
        topic: value.unit === "speaking" ? value.topic : undefined,
        audienceProfile: value.unit === "speaking" ? value.audienceProfile : undefined };
      const { rows } = await tx.query<{ enquiry_id: string; reference: string; created: boolean }>(
        "select enquiry_id,reference,created from crm.fn_intake_enquiry($1,'event','web_form',$2,$3,$4,$5::jsonb,'{}',$6)",
        [value.unit, value.name, value.email, value.phone ?? null, JSON.stringify(details), value.idempotencyKey],
      );
      await tx.query("select ops.fn_record_engagement_request($1,$2::jsonb)",
        [rows[0]!.enquiry_id, JSON.stringify(details)]);
      // FND-ID-02: a private status link, fresh on every call (the token is stored hashed, so a replay cannot recover it).
      await tx.query("select core.fn_issue_guest_token('enquiry',$1,$2)", [rows[0]!.enquiry_id, hash]);
      return { reference: rows[0]!.reference, created: rows[0]!.created };
    });
    const statusPath = guestStatusPath(reference, token);
    if (created && emailConfigured()) {
      await sendConfirmation(sendEmail, engagementRequestReceived({ to: value.email, name: value.name, reference,
        unit: value.unit, eventName: value.eventName, statusUrl: absoluteUrl(statusPath) }));
    }
    return { ok: true, reference, demo: false, statusPath };
  } catch (error) {
    console.error("engagement intake failed", fromDatabaseError(error).code);
    return { ok: false, message: "We could not send your request. Your answers are still here; try again in a minute." };
  }
}
