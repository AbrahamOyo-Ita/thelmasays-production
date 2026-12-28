"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { removeSubscription, savePreferences, setPushPreference } from "@/domain/ntf/inbox";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";

export type PrefState = { ok: boolean; message: string } | null;
const PATH = "/admin/settings/notifications";

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}

export async function savePreferencesAction(_: PrefState, form: FormData): Promise<PrefState> {
  const actor = await live();
  if (!actor) return { ok: false, message: "Sign in with a staff account to change alerts." };
  const parsed = z
    .object({ quietStart: z.string(), quietEnd: z.string() })
    .safeParse({ quietStart: form.get("quietStart"), quietEnd: form.get("quietEnd") });
  if (!parsed.success) return { ok: false, message: "Enter quiet hours like 22:00 and 07:00." };
  try {
    await savePreferences(actor, { ...parsed.data, highInQuiet: form.get("highInQuiet") === "on", digest: form.get("digest") === "on" });
    revalidatePath(PATH);
    return { ok: true, message: "Saved. New alerts follow these settings." };
  } catch (e) {
    return { ok: false, message: fromDatabaseError(e).message };
  }
}

const choice = z.enum(["default", "on", "off"]);

export async function setPushPreferenceAction(scope: { unitId: string | null; category: string | null }, value: string): Promise<PrefState> {
  const actor = await live();
  if (!actor) return { ok: false, message: "Sign in with a staff account to change alerts." };
  const v = choice.safeParse(value);
  if (!v.success) return { ok: false, message: "Choose on, off or default." };
  try {
    await setPushPreference(actor, { ...scope, enabled: v.data === "default" ? null : v.data === "on" });
    revalidatePath(PATH);
    return { ok: true, message: "Saved." };
  } catch (e) {
    return { ok: false, message: fromDatabaseError(e).message };
  }
}

export async function removeDeviceAction(id: string): Promise<PrefState> {
  const actor = await live();
  if (!actor) return { ok: false, message: "Sign in with a staff account to change devices." };
  const removed = await removeSubscription(actor, id).catch(() => false);
  revalidatePath(PATH);
  return removed ? { ok: true, message: "Device removed. It gets no more alerts." } : { ok: false, message: "That device was already removed." };
}
