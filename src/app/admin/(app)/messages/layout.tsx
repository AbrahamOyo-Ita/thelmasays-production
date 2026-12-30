import { ConversationList } from "@/components/admin/messages/conversation-list";
import { requireStaff } from "@/lib/auth/staff";
import { staffConversations } from "@/domain/crm/messages";

export const dynamic = "force-dynamic";

/** D-078: chats on the left, the open chat on the right from 1024 px; one at a time on phones, like WhatsApp. */
export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const actor = session.mode === "live" ? session.actor : null;
  const first = await staffConversations(actor, "open").catch(() => ({ items: [], unread: 0 }));
  return (
    <div className="pt-2 lg:grid lg:h-[calc(100svh-7rem)] lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)] lg:gap-4">
      <ConversationList initial={first.items} initialUnread={first.unread} demo={!actor} />
      {children}
    </div>
  );
}
