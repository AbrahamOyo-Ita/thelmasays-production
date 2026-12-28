"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";
import { getEnquiryRepo } from "@/domain/crm/enquiries";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUSES } from "@/domain/crm/enquiry-status";
import { kickNotifications } from "@/domain/ntf/kick";

export type ActionState = { ok: boolean; message: string; at: number } | null;

const id = z.uuid();

async function run(enquiryId: string, fn: (repo: Exclude<Awaited<ReturnType<typeof getEnquiryRepo>>, { mode: "signed_out" }>) => Promise<string>): Promise<ActionState> {
  try {
    const repo = await getEnquiryRepo();
    if (repo.mode === "signed_out") throw new DomainError("UNAUTHENTICATED", "Your session ended. Sign in again.");
    const message = await fn(repo);
    kickNotifications();
    revalidatePath(`/admin/enquiries/${enquiryId}`);
    revalidatePath("/admin/enquiries");
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    const e = fromDatabaseError(error);
    return { ok: false, message: e.message, at: Date.now() };
  }
}

const transitionInput = z.object({
  id,
  to: z.enum(ENQUIRY_STATUSES),
  reason: z.string().trim().max(500, "Keep the reason under 500 characters.").optional(),
});

export async function transitionEnquiry(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = transitionInput.safeParse({ id: form.get("id"), to: form.get("to"), reason: form.get("reason") ?? undefined });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again.", at: Date.now() };
  const { id: enquiryId, to, reason } = parsed.data;
  return run(enquiryId, async (repo) => {
    await repo.transition(enquiryId, to, reason || null);
    return `Moved to ${ENQUIRY_STATUS_LABEL[to]}.`;
  });
}

const assignInput = z.object({ id, owner: z.union([z.uuid(), z.literal("")]) });

export async function assignEnquiry(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = assignInput.safeParse({ id: form.get("id"), owner: form.get("owner") ?? "" });
  if (!parsed.success) return { ok: false, message: "Choose someone from the list.", at: Date.now() };
  const { id: enquiryId, owner } = parsed.data;
  return run(enquiryId, async (repo) => {
    await repo.assign(enquiryId, owner || null);
    return owner ? "Owner saved." : "Enquiry is now unassigned.";
  });
}

const noteInput = z.object({
  id,
  body: z.string().trim().min(1, "Write something first.").max(5000, "Keep notes under 5,000 characters."),
});

export async function addEnquiryNote(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = noteInput.safeParse({ id: form.get("id"), body: form.get("body") ?? "" });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the note and try again.", at: Date.now() };
  const { id: enquiryId, body } = parsed.data;
  return run(enquiryId, async (repo) => {
    await repo.addNote(enquiryId, body);
    return "Note added.";
  });
}
