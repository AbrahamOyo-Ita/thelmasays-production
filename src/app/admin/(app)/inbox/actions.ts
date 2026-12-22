"use server";

import { revalidatePath } from "next/cache";
import { markAllRead, unreadCount } from "@/domain/ntf/inbox";
import { getStaffSession } from "@/lib/auth/staff";

/** The bell polls this while the app is visible. Null when nothing is connected. */
export async function unreadCountAction(): Promise<number | null> {
  const session = await getStaffSession();
  if (session.mode !== "live") return session.mode === "demo" ? 2 : null;
  return unreadCount(session.actor).catch(() => null);
}

export async function markAllReadAction(): Promise<void> {
  const session = await getStaffSession();
  if (session.mode !== "live") return;
  await markAllRead(session.actor);
  revalidatePath("/admin/inbox");
}
