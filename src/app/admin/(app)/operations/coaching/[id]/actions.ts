"use server";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";

export type DeliveryState = { ok: boolean; message: string } | null;
const result = (ok: boolean, message: string): DeliveryState => ({ ok, message });
async function run(id: string, sql: string, values: unknown[]): Promise<DeliveryState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return result(false, "Sign in to manage this session.");
  try {
    await withTx(session.actor, (tx) => tx.query(sql, values));
    revalidatePath(`/admin/operations/coaching/${id}`);
    return result(true, "Saved.");
  } catch (error) { return result(false, fromDatabaseError(error).message); }
}
export async function saveMeetingLink(_: DeliveryState, form: FormData): Promise<DeliveryState> {
  const parsed = z.object({ id: z.uuid(), link: z.url().startsWith("https://").max(500) })
    .safeParse({ id: form.get("id"), link: form.get("link") });
  if (!parsed.success) return result(false, "Enter a secure meeting link.");
  return run(parsed.data.id, "select ops.fn_set_coaching_meeting_link($1,$2)", [parsed.data.id, parsed.data.link]);
}
export async function finishCoaching(_: DeliveryState, form: FormData): Promise<DeliveryState> {
  const parsed = z.object({ id: z.uuid(), outcome: z.enum(["completed","no_show"]) })
    .safeParse({ id: form.get("id"), outcome: form.get("outcome") });
  if (!parsed.success) return result(false, "Choose an outcome.");
  return run(parsed.data.id, "select ops.fn_finish_coaching_booking($1,$2)",
    [parsed.data.id, parsed.data.outcome === "no_show"]);
}
