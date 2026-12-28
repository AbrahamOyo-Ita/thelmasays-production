"use server";

import { z } from "@/lib/zod";
import { cleaningRequestSchema, isOutOfArea } from "@/domain/ops/cleaning-request";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { makeReference } from "@/lib/reference";
import { guestStatusPath, newGuestToken } from "@/lib/guest-token";
import { demoAllowed } from "@/lib/demo";
import { kickNotifications } from "@/domain/ntf/kick";
import { headers } from "next/headers";
import { demoCohorts } from "@/content/demo-training";
import { registerForCohort } from "@/domain/ops/training";
import { registrationSchema, type RegistrationResult } from "@/domain/ops/training-schema";
import { fromDatabaseError } from "@/lib/db/errors";
import { subscribe } from "@/domain/cms/articles";
import { emailConfigured, sendEmail, type SendEmail } from "@/lib/email";
import { cleaningRequestReceived, sendConfirmation } from "@/domain/ntf/confirmations";
import { absoluteUrl } from "@/lib/site";

export type SubscribeState = { status: "idle" } | { status: "success" } | { status: "error"; message: string };

/** WEB-011: stores a pending subscriber with the policy version and sends the confirm email (double opt-in). */
export async function subscribeAction(_prev: SubscribeState, form: FormData): Promise<SubscribeState> {
  const parsed = z.email().max(200).safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { status: "error", message: "Enter a valid email address, like you@example.com." };
  if (String(form.get("company") ?? "")) return { status: "success" }; // Honeypot: bots fill hidden fields.
  if (!databaseConfigured()) return demoAllowed() ? { status: "success" } : { status: "error", message: "Sign-up is not available right now. Try again later." };
  try {
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    await subscribe(parsed.data, "insights", { sendEmail: safeSend, origin });
    return { status: "success" };
  } catch (error) {
    console.error("newsletter sign-up failed", fromDatabaseError(error).code);
    return { status: "error", message: "We could not sign you up just now. Try again in a minute." };
  }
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
    kickNotifications();
    const statusPath = guestStatusPath(result.reference, result.token);
    // D-071: the customer's copy, once (a replay of the same request sends nothing).
    if (result.created && data.email) {
      await sendConfirmation(safeSend, cleaningRequestReceived({ to: data.email, name: data.name, reference: result.reference,
        statusUrl: absoluteUrl(statusPath), outOfArea: result.outOfArea }));
    }
    return { ok: true, reference: result.reference, outOfArea: result.outOfArea, replay: !result.created, demo: false, statusPath };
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

/** TRN-002: register for a cohort. Paid cohorts hold a seat for 30 minutes and send the customer to the pay page. */
export async function registerForTrainingAction(input: unknown): Promise<RegistrationResult> {
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: "Some details need another look.", fields };
  }
  const data = parsed.data;
  if (!databaseConfigured() && demoAllowed()) {
    const cohort = demoCohorts.find((c) => c.cohortId === data.cohortId);
    if (!cohort) return { ok: false, message: "This cohort is not taking registrations.", fields: {} };
    const reference = makeReference("TR");
    if (cohort.seatsLeft === 0) return { ok: true, status: "waitlisted", reference, payPath: null, demo: true };
    if (cohort.feeKobo === "0") return { ok: true, status: "confirmed", reference, payPath: null, demo: true };
    return { ok: true, status: "held", reference, payPath: "/pay/INV-2026-000001?t=demo", demo: true };
  }
  try {
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const r = await registerForCohort({ cohortId: data.cohortId, fullName: data.fullName, email: data.email, phone: data.phone, idempotencyKey: data.idempotencyKey }, { sendEmail: safeSend, origin });
    kickNotifications();
    if (r.status === "expired" || r.status === "cancelled") return { ok: false, message: "This registration is no longer active. Start again.", fields: {} };
    return { ok: true, status: r.status, reference: r.reference, payPath: r.payPath, demo: false };
  } catch (error) {
    const e = fromDatabaseError(error);
    if (e.code === "DUPLICATE_APPLICATION" || e.code === "VALIDATION_FAILED" || e.code === "NOT_FOUND") return { ok: false, message: e.message, fields: {} };
    console.error("training registration failed", e.code);
    return { ok: false, message: "We could not register you just now. Try again in a minute, or message us on WhatsApp.", fields: {} };
  }
}

/** Email is best effort: a registration never fails because a confirmation could not be sent. */
const safeSend: SendEmail = async (m) => {
  if (emailConfigured()) await sendEmail(m);
};

