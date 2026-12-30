"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { ChatRoom, type ThreadMeta } from "@/components/chat/chat-room";
import { topicLabel, type StaffThread } from "@/domain/crm/chat-types";
import { mailtoLink, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/cn";
import { AdminIcon } from "../icons";
import { avatarTone, initials } from "./conversation-list";

const read = (json: unknown) => {
  const t = json as StaffThread;
  return { messages: t.messages, status: t.status, otherReadAt: t.visitorReadAt };
};

const action = "grid size-11 shrink-0 place-items-center rounded-full text-grey-700 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-burgundy-700";

/** D-078: the team's side of a chat. Header with the person and quick ways to reach them; mark done or reopen. */
export function StaffChat({ thread, customerHref }: { thread: StaffThread; customerHref: string | null }) {
  const [status, setStatus] = useState(thread.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onMeta = useCallback((m: ThreadMeta) => setStatus(m.status), []);
  const first = thread.contact.name.split(/\s+/)[0] ?? "";
  const hello = `Hello ${first}, this is ThelmaSays about your message ${thread.reference}.`;

  const toggle = async () => {
    const to = status === "open" ? "closed" : "open";
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/messages/${thread.id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) setStatus(to);
    else setError(to === "closed" ? "Could not mark this chat as done. Try again." : "Could not reopen this chat. Try again.");
  };

  return (
    <section aria-label={`Chat with ${thread.contact.name}`}
      className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] bottom-0 z-20 flex flex-col overflow-hidden bg-white md:top-[calc(4.5rem+env(safe-area-inset-top))] lg:static lg:h-full lg:rounded-panel lg:shadow-panel">
      <header className="flex items-center gap-2 border-b border-grey-200 bg-white px-2 py-2 sm:px-4">
        <Link href="/admin/messages" aria-label="Back to all messages" className={cn(action, "lg:hidden")}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </Link>
        <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center rounded-full text-small font-bold", avatarTone(thread.id))}>{initials(thread.contact.name)}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-sans text-base font-semibold">{thread.contact.name}</h1>
          <p className="truncate text-micro text-grey-500">{topicLabel(thread.topic)} · {thread.reference}{status === "closed" ? " · Done" : ""}</p>
        </div>
        {thread.contact.phone && (
          <>
            <a href={`tel:${thread.contact.phone}`} aria-label={`Call ${thread.contact.name}`} className={cn(action, "hidden md:grid")}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4h3.5l1.5 4.5-2.2 1.3a11 11 0 0 0 6.4 6.4l1.3-2.2L20 15.5V19a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z" /></svg>
            </a>
            <a href={whatsappLink(hello, thread.contact.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${thread.contact.name}`} className={action}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.3 15.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 0 1 12 3.8Zm-3 4.3c-.2 0-.5 0-.7.3-.3.3-1 1-1 2.3s1 2.7 1.1 2.9c.2.2 1.9 3 4.7 4.1 2.3.9 2.8.7 3.3.7.5-.1 1.6-.7 1.8-1.3.2-.7.2-1.2.1-1.3l-.5-.3-1.9-.9c-.3-.1-.5-.2-.7.1l-.9 1.1c-.1.2-.3.2-.6.1-.3-.2-1.2-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5.3-.5c.1-.1.1-.3 0-.5l-.8-2c-.2-.5-.4-.5-.6-.5H9Z" /></svg>
            </a>
          </>
        )}
        {thread.contact.email && (
          <a href={mailtoLink(`Your message ${thread.reference}`, `${hello}\n\n`, thread.contact.email)} aria-label={`Email ${thread.contact.name}`} className={cn(action, "hidden md:grid")}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>
          </a>
        )}
        {customerHref && (
          <Link href={customerHref} aria-label={`Open ${thread.contact.name}'s customer record`} className={cn(action, "hidden md:grid")}>
            <AdminIcon name="customers" size={20} />
          </Link>
        )}
        <button type="button" onClick={toggle} disabled={busy}
          className={cn("ml-1 min-h-11 shrink-0 rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms] disabled:opacity-50",
            status === "open" ? "bg-grey-100 text-grey-950 hover:bg-grey-200" : "bg-burgundy-700 text-white hover:bg-burgundy-900")}>
          {status === "open" ? "Mark done" : "Reopen"}
        </button>
      </header>
      {error && <p role="alert" className="bg-danger-50 px-4 py-2 text-small text-danger-700">{error}</p>}
      <ChatRoom side="staff" threadUrl={`/api/admin/messages/${thread.id}`} sendUrl={`/api/admin/messages/${thread.id}`} read={read} onMeta={onMeta}
        initial={{ messages: thread.messages, status: thread.status, otherReadAt: thread.visitorReadAt }}
        closedNote="Marked done. A new message from either side opens it again." placeholder={`Reply to ${first}`} />
    </section>
  );
}
