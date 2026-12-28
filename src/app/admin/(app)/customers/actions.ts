"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { addCustomerNote, dismissDuplicate, mergeCustomers } from "@/domain/crm/customers";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";

export type CustomerState = { ok: boolean; message: string } | null;

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}

/** FND-CRM-05: notes belong to one business and only its staff read them. */
export async function addNoteAction(_: CustomerState, form: FormData): Promise<CustomerState> {
  const p = z.object({ customerId: z.uuid(), unitId: z.uuid(), body: z.string().trim().min(1, "Write the note first.").max(5000, "Keep notes under 5,000 characters.") })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { ok: false, message: p.error.issues[0]!.message };
  const actor = await live();
  if (!actor) return { ok: false, message: "Sign in with a staff account first." };
  try {
    await addCustomerNote(actor, p.data.customerId, p.data.unitId, p.data.body);
    revalidatePath(`/admin/customers/${p.data.customerId}`);
    return { ok: true, message: "Note added." };
  } catch (error) {
    return { ok: false, message: fromDatabaseError(error).message };
  }
}

/** FND-CRM-02/03: merge a possible duplicate into this record, or dismiss the match. */
export async function duplicateAction(_: CustomerState, form: FormData): Promise<CustomerState> {
  const p = z.object({ keepId: z.uuid(), otherId: z.uuid(), candidateId: z.uuid(), decision: z.enum(["merge", "dismiss"]) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { ok: false, message: "Choose a record." };
  const actor = await live();
  if (!actor) return { ok: false, message: "Sign in with a staff account first." };
  try {
    if (p.data.decision === "merge") await mergeCustomers(actor, p.data.keepId, p.data.otherId);
    else await dismissDuplicate(actor, p.data.candidateId);
    revalidatePath(`/admin/customers/${p.data.keepId}`);
    revalidatePath("/admin/customers");
    return { ok: true, message: p.data.decision === "merge" ? "Merged. Everything from the other record is now here." : "Marked as a different person." };
  } catch (error) {
    return { ok: false, message: fromDatabaseError(error).message };
  }
}
