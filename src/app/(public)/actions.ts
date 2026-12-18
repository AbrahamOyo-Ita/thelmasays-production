"use server";

import { z } from "zod";
import { cleaningRequestSchema, isOutOfArea } from "@/domain/ops/cleaning-request";
import { makeReference } from "@/lib/reference";

export type SubscribeState = { status: "idle" } | { status: "success" } | { status: "error"; message: string };

/** WEB-011 (Sprint 0): validate only. Week 2 stores a pending subscriber and sends the double opt-in email. */
export async function subscribeAction(_prev: SubscribeState, form: FormData): Promise<SubscribeState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", message: "Enter a valid email address, like you@example.com." };
  return { status: "success" };
}

export type CleaningResult =
  | { ok: true; reference: string; outOfArea: boolean; statusPath: string; replay: boolean }
  | { ok: false; code: "VALIDATION_FAILED"; message: string; fields: Record<string, string> };

/**
 * D-007 mock for the Crystal Clean request. Uses the real schema and returns a CC- reference.
 * CLN-002: the same idempotency key returns the same reference (per server instance in Sprint 0;
 * Week 2 moves this to Postgres with a unique key). Nothing is stored or sent.
 */
const seen = new Map<string, string>();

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
  const prior = seen.get(data.idempotencyKey);
  const reference = prior ?? makeReference("CC");
  if (!prior) {
    seen.set(data.idempotencyKey, reference);
    if (seen.size > 5000) seen.delete(seen.keys().next().value as string);
  }
  await new Promise((r) => setTimeout(r, 700)); // Feels like a real network round trip in the demo.
  return { ok: true, reference, outOfArea: isOutOfArea(data.area), statusPath: `/r/${reference}?t=demo`, replay: Boolean(prior) };
}
