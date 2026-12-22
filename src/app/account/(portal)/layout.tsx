import type { Metadata } from "next";
import { AccountShell } from "@/components/account/shell";
import { customerUnreadCount } from "@/domain/ntf/inbox";
import { demoCustomerInbox, demoPortal } from "@/content/demo-account";
import { requireCustomer } from "@/lib/auth/customer";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { default: "Your account", template: "%s · Your ThelmaSays account" }, robots: { index: false, follow: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireCustomer();
  if (s.mode === "demo") {
    return <AccountShell name={demoPortal.name} unread={demoCustomerInbox.filter((n) => !n.readAt).length} live={false}>{children}</AccountShell>;
  }
  if (s.mode === "unavailable") return <AccountShell name={null} unread={0} live={false}>{children}</AccountShell>;
  const [unread, user] = [await customerUnreadCount(s.actor).catch(() => 0), (await (await supabaseServer()).auth.getUser()).data.user];
  const name = typeof user?.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null;
  return <AccountShell name={name} unread={unread} live>{children}</AccountShell>;
}
