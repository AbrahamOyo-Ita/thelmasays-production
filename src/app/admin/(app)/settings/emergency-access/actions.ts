"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { endBreakGlass, openBreakGlass } from "@/domain/core/break-glass";
import { kickNotifications } from "@/domain/ntf/kick";
import { isRecentAuth, SIGN_IN, withNext } from "@/lib/auth/gate";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";

export type BreakGlassState = { ok?: boolean; error?: string; fields?: Record<string, string>; reauth?: string } | null;

const PATH = "/admin/settings/emergency-access";
const input = z.object({
  unitId: z.uuid("Choose a business."),
  reason: z.string().trim().min(10, "Say why you need access, in at least 10 characters.").max(500, "Keep the reason under 500 characters."),
});

/** FND-AUTH-06: two-step sign-in (checked in the database) plus a sign-in within the last 10 minutes. */
export async function openBreakGlassAction(_: BreakGlassState, form: FormData): Promise<BreakGlassState> {
  const s = await getStaffSession();
  if (s.mode !== "live") return { error: "Sign in with a staff account first." };
  const parsed = input.safeParse({ unitId: form.get("unitId"), reason: form.get("reason") });
  if (!parsed.success) return { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (!isRecentAuth(s.actor.authenticatedAt, Date.now())) {
    return { error: "For your safety, sign in again before opening emergency access.", reauth: withNext(SIGN_IN, PATH) };
  }
  try {
    await openBreakGlass(s.actor, parsed.data.unitId, parsed.data.reason);
  } catch (e) {
    return { error: fromDatabaseError(e).message };
  }
  kickNotifications();
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function endBreakGlassAction(form: FormData): Promise<void> {
  const s = await getStaffSession();
  if (s.mode !== "live") return;
  const id = z.uuid().safeParse(form.get("grantId"));
  if (!id.success) return;
  await endBreakGlass(s.actor, id.data);
  revalidatePath("/admin", "layout");
}
