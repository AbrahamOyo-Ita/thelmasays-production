import { AdminShell } from "@/components/admin/shell";
import { requireStaff } from "@/lib/auth/staff";
import { unreadCount } from "@/domain/ntf/inbox";
import { staffUnread } from "@/domain/crm/messages";
import { signOutAction } from "@/app/admin/(auth)/actions";

export const dynamic = "force-dynamic";

/** Staff-only area. Pages call requireStaff() as well, because layouts do not re-render on client navigation. */
export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  if (session.mode === "unavailable") {
    return (
      <div className="mx-auto max-w-xl px-4 pt-16 text-center">
        <h1 className="font-display text-[1.75rem]">The admin is not connected yet</h1>
        <p className="mt-2 text-grey-700">{session.reason} Ask the technical admin to finish the setup.</p>
      </div>
    );
  }
  const actor = session.mode === "live" ? session.actor : null;
  const [unread, messagesUnread] = await Promise.all([
    actor ? unreadCount(actor).catch(() => null) : 2,
    staffUnread(actor).catch(() => null),
  ]);
  return (
    <AdminShell user={session.mode === "live" ? { name: session.name } : null} signOut={signOutAction} unread={unread} messagesUnread={messagesUnread}>
      {children}
    </AdminShell>
  );
}
