"use server";

import { productionBriefSchema } from "@/domain/ops/production-brief";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { fromDatabaseError } from "@/lib/db/errors";
import { makeReference } from "@/lib/reference";
import { guestStatusPath, newGuestToken } from "@/lib/guest-token";
import { emailConfigured, sendEmail } from "@/lib/email";
import { absoluteUrl } from "@/lib/site";
import { productionBriefReceived, sendConfirmation } from "@/domain/ntf/confirmations";

const demoSeen = new Map<string, string>();
export type BriefResult = { ok: true; reference: string; token: string; demo: boolean } |
  { ok: false; message: string; fields?: Record<string, string> };

export async function submitProductionBrief(input: unknown): Promise<BriefResult> {
  const parsed = productionBriefSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: "Check the brief and try again.", fields };
  }
  const value = parsed.data;
  if (!databaseConfigured() && demoAllowed()) {
    const reference = demoSeen.get(value.idempotencyKey) ?? makeReference("PR");
    demoSeen.set(value.idempotencyKey, reference);
    if (demoSeen.size > 5000) demoSeen.delete(demoSeen.keys().next().value as string);
    return { ok: true, reference, token: "demo", demo: true };
  }
  try {
    const { token, hash } = newGuestToken();
    const { reference, created } = await withTx({ kind: "service" }, async (tx) => {
      const details = { service: value.service, summary: value.summary, deliverables: value.deliverables,
        deadline: value.deadline, budgetRange: value.budgetRange, referenceLinks: value.referenceLinks };
      const { rows } = await tx.query<{ enquiry_id: string; reference: string; created: boolean }>(
        "select enquiry_id,reference,created from crm.fn_intake_enquiry('productions',$1,'web_form',$2,$3,$4,$5::jsonb,'{}',$6)",
        [value.service, value.name, value.email, value.phone ?? null, JSON.stringify(details), value.idempotencyKey],
      );
      await tx.query("select ops.fn_record_production_brief($1,$2::jsonb)", [rows[0]!.enquiry_id, JSON.stringify(details)]);
      await tx.query("select core.fn_issue_guest_token('enquiry',$1,$2)", [rows[0]!.enquiry_id, hash]);
      return { reference: rows[0]!.reference, created: rows[0]!.created };
    });
    if (created && emailConfigured()) {
      await sendConfirmation(sendEmail, productionBriefReceived({ to: value.email, name: value.name, reference,
        statusUrl: absoluteUrl(guestStatusPath(reference, token)) }));
    }
    return { ok: true, reference, token, demo: false };
  } catch (error) {
    console.error("production brief failed", fromDatabaseError(error).code);
    return { ok: false, message: "We could not send your brief. Your answers are still here; try again in a minute." };
  }
}
