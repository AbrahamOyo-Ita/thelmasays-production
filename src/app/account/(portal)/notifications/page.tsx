import type { Metadata } from "next";
import Link from "next/link";
import { markAccountInboxReadAction } from "../actions";
import { one, type Search } from "@/components/account/heading";
import { Button } from "@/components/ui/button";
import { DemoLabel } from "@/components/ui/labels";
import { demoCustomerInbox } from "@/content/demo-account";
import { listCustomerInbox, type CustomerInbox } from "@/domain/ntf/inbox";
import { requireCustomer } from "@/lib/auth/customer";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Updates" };

export default async function AccountNotifications({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const s = await requireCustomer("/account/notifications");
  if (s.mode === "unavailable") {
    return <p className="rounded-panel bg-white p-7 text-grey-700 shadow-panel">{s.reason}</p>;
  }
  const demo = s.mode === "demo";
  const inbox: CustomerInbox = demo
    ? { items: demoCustomerInbox, nextCursor: null, unread: demoCustomerInbox.filter((n) => !n.readAt).length }
    : await listCustomerInbox(s.actor, one(q.cursor) || undefined);

  return (
    <section aria-labelledby="updates-title" className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-grey-500">Your account</p>
          <h1 id="updates-title" className="mt-2 font-display text-[2.25rem] leading-tight tracking-[-0.02em]">Updates</h1>
          <p className="mt-1 text-grey-700">
            {inbox.unread === 0 ? "You are all caught up." : `${inbox.unread} new ${inbox.unread === 1 ? "update" : "updates"}.`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {demo && <DemoLabel />}
          {!demo && inbox.unread > 0 && (
            <form action={markAccountInboxReadAction}>
              <Button type="submit" variant="secondary">Mark all as read</Button>
            </form>
          )}
        </div>
      </div>

      {inbox.items.length === 0 ? (
        <div className="rounded-panel bg-white p-8 text-center shadow-panel">
          <p className="font-display text-[1.5rem]">No updates yet</p>
          <p className="mt-2 text-grey-700">When we confirm a payment, offer you a seat or send an invoice, it shows up here.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {inbox.items.map((n) => {
            const unread = !n.readAt;
            const body = (
              <>
                <span aria-hidden="true" className={cn("mt-2 size-2.5 shrink-0 rounded-full", unread ? "bg-burgundy-700" : "bg-grey-300")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block", unread ? "font-semibold text-grey-950" : "text-grey-700")}>
                    {unread && <span className="sr-only">New: </span>}
                    {n.title}
                  </span>
                  <span className="mt-0.5 block text-small text-grey-700">{n.body}</span>
                </span>
                <span className="tabular shrink-0 text-right text-micro text-grey-500">
                  {formatDate(n.createdAt)}
                  <br />
                  {formatTime(n.createdAt)}
                </span>
              </>
            );
            const cls = cn(
              "flex items-start gap-3 rounded-card p-4 shadow-panel transition-colors duration-[200ms]",
              unread ? "bg-white hover:bg-pink-50" : "bg-white/70 hover:bg-white",
            );
            return (
              <li key={n.id}>
                {demo ? <div className={cls}>{body}</div> : <Link href={`/account/notifications/${n.id}`} prefetch={false} className={cls}>{body}</Link>}
              </li>
            );
          })}
        </ul>
      )}
      {inbox.nextCursor && (
        <Link href={`/account/notifications?cursor=${encodeURIComponent(inbox.nextCursor)}`} className="self-center py-3 text-small font-semibold text-burgundy-700 underline underline-offset-4">
          Show older updates
        </Link>
      )}
    </section>
  );
}
