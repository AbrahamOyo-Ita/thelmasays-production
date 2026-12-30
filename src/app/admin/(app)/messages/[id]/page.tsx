import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffChat } from "@/components/admin/messages/staff-chat";
import { requireStaff } from "@/lib/auth/staff";
import { staffThread } from "@/domain/crm/messages";
import { fromDatabaseError } from "@/lib/db/errors";

export const metadata: Metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

/** D-078: one chat. Opening it marks the visitor's messages as read (their ticks turn burgundy). */
export default async function MessageThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const actor = session.mode === "live" ? session.actor : null;
  let thread: Awaited<ReturnType<typeof staffThread>> | null = null;
  try {
    thread = await staffThread(actor, id, null, true);
  } catch (error) {
    const e = fromDatabaseError(error);
    if (e.code === "NOT_FOUND") notFound();
    if (e.code !== "FORBIDDEN") throw error;
  }
  if (thread) return <StaffChat key={thread.id} thread={thread} customerHref={actor && thread.customerId ? `/admin/customers/${thread.customerId}` : null} />;
  return (
      <div className="flex h-full flex-col items-center justify-center rounded-panel bg-white p-10 text-center shadow-panel">
        <h2 className="font-sans text-[1.25rem] font-semibold">This chat belongs to another team</h2>
        <p className="mt-1 max-w-sm text-small text-grey-500">Your role does not cover this business. Ask a general manager if you need to see it.</p>
        <Link href="/admin/messages" className="mt-5 inline-flex min-h-11 items-center rounded-pill bg-grey-100 px-4 text-small font-semibold">Back to messages</Link>
      </div>
  );
}
