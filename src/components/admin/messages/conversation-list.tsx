"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { topicLabel, type StaffConversation } from "@/domain/crm/chat-types";
import { cn } from "@/lib/cn";
import { AdminIcon } from "../icons";
import { UNREAD_EVENT } from "./use-unread";

type Filter = "open" | "unread" | "closed";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "unread", label: "Waiting" },
  { key: "closed", label: "Done" },
];

const TZ = "Africa/Lagos";
const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const time = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const short = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" });

function when(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (day.format(d) === day.format(now)) return time.format(d);
  if (day.format(d) === day.format(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return short.format(d);
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** A calm, stable colour per person, from the brand tints only. */
export function avatarTone(seed: string): string {
  const tones = ["bg-pink-100 text-burgundy-700", "bg-burgundy-700 text-pink-100", "bg-pink-300 text-burgundy-900", "bg-grey-950 text-pink-300", "bg-pink-50 text-burgundy-700"];
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return tones[h % tones.length]!;
}

/**
 * D-078: the chat list, like WhatsApp's: newest first, a pink count on chats waiting for a reply, the last line of
 * each chat. Polls every 15 seconds while visible, and at once when the tab comes back. On phones it hides while a chat is open.
 */
export function ConversationList({ initial, initialUnread, demo }: { initial: StaffConversation[]; initialUnread: number; demo: boolean }) {
  const pathname = usePathname();
  const selected = pathname.match(/^\/admin\/messages\/([^/]+)/)?.[1] ?? null;
  const [filter, setFilter] = useState<Filter>("open");
  const [items, setItems] = useState(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);

  const filterRef = useRef(filter);
  const load = useCallback(async () => {
    const status = filterRef.current === "closed" ? "closed" : "open";
    const res = await fetch(`/api/admin/messages?status=${status}`, { cache: "no-store" }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { items: StaffConversation[]; unread: number } | null;
    if (!res?.ok || !json?.items) return setFailed(true);
    setFailed(false);
    setItems(json.items);
    setUnread(json.unread);
    window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: json.unread }));
  }, []);

  const choose = (f: Filter) => {
    filterRef.current = f;
    setFilter(f);
    void load();
  };

  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    const wake = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((c) => (filter === "unread" ? c.unread : true))
      .filter((c) => !q || [c.name, c.reference, c.preview, c.email ?? "", c.phone ?? "", topicLabel(c.topic)].some((v) => v.toLowerCase().includes(q)));
  }, [items, filter, query]);

  return (
    <section aria-labelledby="messages-title" className={cn("flex min-h-0 flex-col rounded-panel bg-white shadow-panel lg:h-full", selected && "hidden lg:flex")}>
      <div className="px-4 pt-5 pb-3 md:px-5">
        <div className="flex items-center justify-between gap-3">
          <h1 id="messages-title" className="font-sans text-[1.5rem] font-semibold tracking-[-0.03em]">Messages</h1>
          {demo && <span className="rounded-pill bg-warning-50 px-2.5 py-1 text-micro font-semibold text-warning-700">Demo content</span>}
        </div>
        <p className="mt-0.5 text-small text-grey-500" aria-live="polite">{unread ? `${unread} ${unread === 1 ? "chat is" : "chats are"} waiting for a reply` : "Everyone has a reply"}</p>
        <label className="relative mt-4 block">
          <span className="sr-only">Search messages</span>
          <AdminIcon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-grey-500" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, reference or message"
            className="min-h-11 w-full rounded-pill bg-grey-100 pr-4 pl-10 text-small placeholder:text-grey-500 focus:bg-white focus:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] focus:outline-none" />
        </label>
        <div role="group" aria-label="Show" className="mt-3 flex gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => choose(f.key)}
              className={cn("min-h-9 rounded-pill px-3.5 text-small font-semibold transition-colors duration-[200ms]",
                filter === f.key ? "bg-burgundy-900 text-pink-100" : "bg-grey-100 text-grey-700 hover:text-grey-950")}>
              {f.label}{f.key === "unread" && unread > 0 ? ` ${unread}` : ""}
            </button>
          ))}
        </div>
      </div>
      {failed && <p role="status" className="mx-4 mb-2 rounded-card bg-warning-50 px-3 py-2 text-small text-warning-700">Could not refresh. Retrying.</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {shown.length === 0 && (
          <li className="px-4 py-12 text-center">
            <p className="font-semibold">{query ? "No chats match that search" : filter === "closed" ? "No finished chats yet" : filter === "unread" ? "Nobody is waiting" : "No open chats"}</p>
            <p className="mt-1 text-small text-grey-500">{query ? "Try a name, a reference like MS-7K3Q9, or a word from the chat." : "New chats from the contact page show here, and on your phone as an alert."}</p>
          </li>
        )}
        {shown.map((c) => {
          const on = c.id === selected;
          return (
            <li key={c.id}>
              <Link href={`/admin/messages/${c.id}`} aria-current={on ? "page" : undefined}
                className={cn("flex min-h-[4.5rem] items-center gap-3 rounded-[1rem] px-3 py-2.5 transition-colors duration-[200ms]", on ? "bg-pink-50" : "hover:bg-grey-100")}>
                <span aria-hidden="true" className={cn("grid size-12 shrink-0 place-items-center rounded-full text-small font-bold", avatarTone(c.id))}>{initials(c.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate", c.unread ? "font-bold" : "font-semibold")}>{c.name}</span>
                    <span className={cn("shrink-0 text-micro tabular-nums", c.unread ? "font-semibold text-burgundy-700" : "text-grey-500")}>{when(c.lastMessageAt)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={cn("truncate text-small", c.unread ? "text-grey-950" : "text-grey-500")}>
                      {c.lastSender === "staff" && <span className="text-grey-500">You: </span>}{c.preview}
                    </span>
                    {c.unread && <span className="size-2.5 shrink-0 rounded-full bg-pink-500"><span className="sr-only">Waiting for a reply</span></span>}
                  </span>
                  <span className="mt-0.5 block truncate text-micro text-grey-500">{topicLabel(c.topic)} · {c.reference}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
