"use server";

import { z } from "zod";
import { cleaningRequestSchema, isOutOfArea } from "@/domain/ops/cleaning-request";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { makeReference } from "@/lib/reference";
import { guestStatusPath, newGuestToken } from "@/lib/guest-token";
import { demoAllowed } from "@/lib/demo";

export type SubscribeState = { status: "idle" } | { status: "success" } | { status: "error"; message: string };

/** WEB-011 (Sprint 0): validate only. Week 2 stores a pending subscriber and sends the double opt-in email. */
export async function subscribeAction(_prev: SubscribeState, form: FormData): Promise<SubscribeState> {
  const parsed = z.email().safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { status: "error", message: "Enter a valid email address, like you@example.com." };
  return { status: "success" };
}

export type CleaningResult =
  | { ok: true; reference: string; outOfArea: boolean; replay: boolean; demo: boolean; statusPath: string }
  | { ok: false; code: "VALIDATION_FAILED" | "SERVICE_UNAVAILABLE"; message: string; fields: Record<string, string> };

const demoSeen = new Map<string, string>();

/** CLN-001/002: creates a Crystal Clean enquiry through crm.fn_intake_enquiry. The Idempotency key makes double taps safe. */
export async function submitCleaningRequest(input: unknown): Promise<CleaningResult> {
  const parsed = cleaningRequestSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fields[key] ??= issue.message;
    }
    return { ok: false, code: "VALIDATION_FAILED", message: "Some details need another look.", fields };
  }
  const data = parsed.data;

  // No database yet (staging, CI): keep the flow usable and clearly labelled as demo (D-007). Nothing is stored.
  if (!databaseConfigured() && demoAllowed()) {
    const prior = demoSeen.get(data.idempotencyKey);
    const reference = prior ?? makeReference("CC");
    if (!prior) {
      demoSeen.set(data.idempotencyKey, reference);
      if (demoSeen.size > 5000) demoSeen.delete(demoSeen.keys().next().value as string);
    }
    return { ok: true, reference, outOfArea: isOutOfArea(data.area), replay: Boolean(prior), demo: true, statusPath: guestStatusPath(reference, "demo") };
  }

  try {
    const result = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ enquiry_id: string; reference: string; created: boolean }>(
        "select enquiry_id, reference, created from crm.fn_intake_enquiry($1, $2, $3::crm.enquiry_source, $4, $5, $6, $7::jsonb, $8::jsonb, $9::uuid)",
        ["crystal-clean", data.service, "web_form", data.name, data.email || null, data.phone,
          JSON.stringify({ propertyType: data.propertyType, rooms: data.rooms, preferredDate: data.preferredDate,
            timeWindow: data.timeWindow, area: data.area, address: data.address, landmark: data.landmark,
            accessNotes: data.accessNotes || null }), "{}", data.idempotencyKey],
      );
      const row = rows[0];
      if (!row) throw new Error("No enquiry returned");
      await tx.query("select ops.fn_create_booking($1, $2)", [row.enquiry_id, data.idempotencyKey]);
      const active = await tx.query<{ available: boolean }>(
        "select exists (select 1 from core.fn_public_service_areas('crystal-clean') where lower(area) = lower($1)) as available",
        [data.area],
      );
      // FND-ID-02: a fresh status link each time (a replay cannot recover the old token, which is stored hashed).
      const { token, hash } = newGuestToken();
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [row.enquiry_id, hash]);
      return { ...row, token, outOfArea: !active.rows[0]?.available };
    });
    return {
      ok: true, reference: result.reference, outOfArea: result.outOfArea, replay: !result.created, demo: false,
      statusPath: guestStatusPath(result.reference, result.token),
    };
  } catch (error) {
    // Log the code only: the request holds personal details.
    console.error("cleaning request intake failed", (error as { code?: string }).code ?? "unknown");
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: "We could not send your request just now. Your answers are saved on this device: try again in a minute, or message us on WhatsApp.",
      fields: {},
    };
  }
}
