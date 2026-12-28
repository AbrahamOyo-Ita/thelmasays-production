"use server";

import { revalidatePath } from "next/cache";
import { listInbox, markAllRead, unreadCount, type Priority } from "@/domain/ntf/inbox";
import { getStaffSession } from "@/lib/auth/staff";

/** The bell polls this while the app is visible. Null when nothing is connected. */
export async function unreadCountAction(): Promise<number | null> {
  const session = await getStaffSession();
  if (session.mode !== "live") return session.mode === "demo" ? 2 : null;
  return unreadCount(session.actor).catch(() => null);
}

export type InboxPulse = {
  unread: number | null;
  latest: { id: string; title: string; body: string; unitName: string | null; priority: Priority } | null;
  demo: boolean;
};

/**
 * The bell polls this while the app is visible: the unread count plus the newest unread alert,
 * so a new arrival can show as a banner. Null count when nothing is connected.
 */
export async function inboxPulseAction(): Promise<InboxPulse> {
  const session = await getStaffSession();
  if (session.mode === "demo") {
    return {
      unread: 2,
      latest: { id: "demo", title: "New enquiry", body: "Crystal Clean: office clean, CC-DEMO1", unitName: "Crystal Clean", priority: "high" },
      demo: true,
    };
  }
  if (session.mode !== "live") return { unread: null, latest: null, demo: false };
  try {
    const page = await listInbox(session.actor, { unread: true });
    const first = page.items[0];
    return {
      unread: page.unread,
      latest: first ? { id: first.id, title: first.title, body: first.body, unitName: first.unitName, priority: first.priority } : null,
      demo: false,
    };
  } catch {
    return { unread: null, latest: null, demo: false };
  }
}

export async function markAllReadAction(): Promise<void> {
  const session = await getStaffSession();
  if (session.mode !== "live") return;
  await markAllRead(session.actor);
  revalidatePath("/admin/inbox");
}
