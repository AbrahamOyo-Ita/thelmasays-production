import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/admin/dashboard/panel";
import { MarkAllRead } from "@/components/admin/inbox/mark-all-read";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { demoInbox } from "@/domain/ntf/inbox-demo";
import { listInbox, PRIORITIES, type InboxItem, type InboxPage, type Priority, type PushState } from "@/domain/ntf/inbox";
import { requireStaff } from "@/lib/auth/staff";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";

const PRIORITY: Record<Priority, { label: string; tone: "danger" | "warning" | "info" | "neutral" }> = {
  critical: { label: "Critical", tone: "danger" },
  high: { label: "High", tone: "warning" },
  normal: { label: "Normal", tone: "info" },
  low: { label: "Low", tone: "neutral" },
};

/** NTF-009: delivery state in plain words. Sent means the push service accepted it, never that it was seen. */
const PUSH: Record<PushState, string> = {
  sent: "Sent to your devices",
  sending: "Sending",
  held: "Held for quiet hours",
  digest: "In your morning digest",
  summary: "Sent as a summary",
  collapsed: "Grouped with other alerts",
  inbox: "Inbox only",
  failed: "Not delivered to your devices",
  no_device: "No device set up for alerts",
};

type Search = { unit?: string; priority?: string; unread?: string; cursor?: string };

function hrefWith(current: Search, change: Partial<Search>): string {
  const next = { ...current, ...change, cursor: change.cursor };
  const q = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])));
  const s = q.toString();
  return s ? `/admin/inbox?${s}` : "/admin/inbox";
}

function Pill({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex min-h-11 items-center rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms]",
        active ? "bg-grey-950 text-white" : "bg-white text-grey-700 shadow-panel hover:text-grey-950",
      )}
    >
      {children}
    </Link>
  );
}

function Item({ n, demo }: { n: InboxItem; demo: boolean }) {
  const unread = !n.readAt;
  const p = PRIORITY[n.priority];
  return (
    <li className="relative flex gap-3 rounded-tile p-4 transition-colors duration-[200ms] hover:bg-pink-50">
      <span aria-hidden="true" className={cn("mt-2 size-2 shrink-0 rounded-full", unread ? "bg-burgundy-700" : "bg-transparent")} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <Link
            href={demo ? "/admin/inbox" : `/admin/inbox/${n.id}`}
            prefetch={false}
            className={cn("min-w-0 after:absolute after:inset-0 after:content-['']", unread ? "font-semibold text-grey-950" : "text-grey-700")}
          >
            {unread && <span className="sr-only">Unread: </span>}
            {n.title}
          </Link>
          <StatusBadge status={p.tone}>{p.label}</StatusBadge>
        </div>
        {n.body && <p className="mt-0.5 text-small text-grey-700">{n.body}</p>}
        <p className="mt-1.5 text-micro text-grey-500">
          {formatDate(n.createdAt)}, {formatTime(n.createdAt)} · {PUSH[n.push]}
          {n.openedAt ? " · Opened" : n.readAt ? " · Read" : ""}
        </p>
      </div>
    </li>
  );
}

export default async function InboxPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const sp = await searchParams;
  const priority = PRIORITIES.includes(sp.priority as Priority) ? (sp.priority as Priority) : undefined;
  const demo = session.mode === "demo";
  let data: InboxPage;
  if (demo) {
    const all = demoInbox();
    data = { ...all, items: all.items.filter((i) => (!priority || i.priority === priority) && (!sp.unread || !i.readAt)) };
  } else {
    data = await listInbox(session.actor, { unit: sp.unit, priority, unread: sp.unread === "1", cursor: sp.cursor });
  }

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Inbox</h1>
          <p className="mt-1 text-small text-grey-500">
            {data.unread ? `${data.unread} unread.` : "All caught up."} Every alert lands here, even when your phone stays quiet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {demo && <DemoLabel />}
          {data.unread > 0 && !demo && <MarkAllRead />}
          <Link href="/admin/settings/notifications" className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold shadow-panel hover:text-burgundy-700">
            Alert settings
          </Link>
        </div>
      </header>

      <nav aria-label="Filter alerts" className="mt-5 flex flex-wrap items-center gap-2">
        <Pill href={hrefWith(sp, { priority: undefined, unread: undefined })} active={!priority && !sp.unread}>All</Pill>
        <Pill href={hrefWith(sp, { unread: sp.unread ? undefined : "1" })} active={Boolean(sp.unread)}>Unread</Pill>
        {PRIORITIES.map((p) => (
          <Pill key={p} href={hrefWith(sp, { priority: priority === p ? undefined : p })} active={priority === p}>
            {PRIORITY[p].label}
          </Pill>
        ))}
        {data.units.length > 1 && !demo && (
          <form action="/admin/inbox" className="flex items-center gap-2">
            {priority && <input type="hidden" name="priority" value={priority} />}
            {sp.unread && <input type="hidden" name="unread" value="1" />}
            <label htmlFor="inbox-unit" className="sr-only">Business</label>
            <select id="inbox-unit" name="unit" defaultValue={sp.unit ?? ""} className="min-h-11 rounded-pill border-0 bg-white px-4 text-small font-semibold shadow-panel">
              <option value="">Every business</option>
              {data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            <button type="submit" className="min-h-11 rounded-pill bg-white px-4 text-small font-semibold shadow-panel hover:text-burgundy-700">Show</button>
          </form>
        )}
      </nav>

      <Panel className="mt-5" aria-label="Alerts">
        {data.items.length ? (
          <ul className="-mx-2 -my-2">{data.items.map((n) => <Item key={n.id} n={n} demo={demo} />)}</ul>
        ) : (
          <div className="py-10 text-center">
            <p className="font-semibold">Nothing here</p>
            <p className="mt-1 text-small text-grey-500">
              {priority || sp.unread || sp.unit ? "No alerts match these filters." : "New enquiries, receipts to check and payment alerts will appear here."}
            </p>
          </div>
        )}
      </Panel>
      {data.nextCursor && (
        <div className="mt-4 text-center">
          <Link href={hrefWith(sp, { cursor: data.nextCursor })} className="inline-flex min-h-11 items-center rounded-pill bg-white px-5 text-small font-semibold shadow-panel hover:text-burgundy-700">
            Older alerts
          </Link>
        </div>
      )}
    </div>
  );
}
