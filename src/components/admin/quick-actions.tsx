"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { AdminIcon, type IconName } from "./icons";
import { adminSidebar } from "./nav";

/** D-064: the things Thelma and her managers reach for most, one tap from anywhere. Each opens an existing screen. */
const actions: { label: string; hint: string; href: string; icon: IconName }[] = [
  { label: "Reply to enquiries", hint: "New requests, oldest first", href: "/admin/enquiries", icon: "enquiries" },
  { label: "Block time", hint: "Travel, rest or a private event", href: "/admin/calendar", icon: "calendar" },
  { label: "Check transfers", hint: "Receipts waiting for approval", href: "/admin/finance", icon: "wallet" },
  { label: "Today's jobs", hint: "Who is where, and when", href: "/admin/operations/day", icon: "broom" },
  { label: "Write an article", hint: "Draft now, publish when ready", href: "/admin/content/new", icon: "content" },
  { label: "Check in guests", hint: "Scan tickets at the door", href: "/admin/events", icon: "ticket" },
  { label: "Invite staff", hint: "Send a sign-in invitation", href: "/admin/settings/staff", icon: "customers" },
  { label: "Alert settings", hint: "Quiet hours and this phone", href: "/admin/settings/notifications", icon: "bell" },
];

/**
 * A "+" button that opens Quick actions: a bottom sheet on phones, a centred palette on larger screens.
 * Type to search every section. Cmd+K or Ctrl+K opens it from anywhere. Native <dialog> keeps focus inside
 * and closes on Escape.
 */
export function QuickActions() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  const open = () => {
    setQuery("");
    dialog.current?.showModal();
    window.requestAnimationFrame(() => input.current?.focus());
  };
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) close();
        else open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const shownActions = useMemo(() => (q ? actions.filter((a) => `${a.label} ${a.hint}`.toLowerCase().includes(q)) : actions), [q]);
  const shownSections = useMemo(() => (q ? adminSidebar.filter((s) => s.label.toLowerCase().includes(q)) : []), [q]);
  const first = shownActions[0]?.href ?? shownSections[0]?.href;

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" className="glass-button grid size-11 place-items-center rounded-full text-grey-950 transition-transform duration-[200ms] active:scale-95">
        <AdminIcon name="plus" size={20} />
        <span className="sr-only">Quick actions</span>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="qa-title"
        onClick={(e) => e.target === dialog.current && close()}
        className="qa-dialog glass-sheet m-0 mt-auto w-full max-w-none rounded-t-[1.75rem] p-0 text-grey-950 sm:m-auto sm:max-w-lg sm:rounded-[1.75rem]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-pill bg-grey-950/15 sm:hidden" aria-hidden="true" />
        <div className="px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="qa-title" className="text-[1.375rem] font-semibold tracking-[-0.03em]">
              Quick <em className="serif-em">actions</em>
            </h2>
            <button type="button" onClick={close} className="rounded-pill px-3 py-2 text-small font-semibold text-burgundy-700 hover:bg-grey-950/5">
              Done
            </button>
          </div>

          <form
            role="search"
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (first) {
                close();
                router.push(first);
              }
            }}
          >
            <label htmlFor="qa-search" className="sr-only">
              Search actions and sections
            </label>
            <div className="flex min-h-12 items-center gap-2.5 rounded-[0.875rem] bg-grey-950/[0.06] px-3.5">
              <AdminIcon name="search" size={18} className="text-grey-500" />
              <input
                ref={input}
                id="qa-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actions and sections"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-ui outline-none placeholder:text-grey-500"
              />
              <kbd className="hidden rounded-[0.375rem] bg-white/80 px-1.5 py-0.5 text-micro text-grey-500 sm:inline">⌘K</kbd>
            </div>
          </form>

          {shownActions.length > 0 && (
            <ul className="mt-5 grid grid-cols-2 gap-2.5">
              {shownActions.map((a) => (
                <li key={a.href + a.label}>
                  <Link href={a.href} onClick={close} className="qa-tile flex h-full flex-col gap-3 rounded-[1.125rem] p-3.5 transition-transform duration-[200ms] active:scale-[0.97]">
                    <span aria-hidden="true" className="grid size-9 place-items-center rounded-[0.75rem] bg-burgundy-900 text-pink-300">
                      <AdminIcon name={a.icon} size={18} />
                    </span>
                    <span>
                      <span className="block text-small font-semibold">{a.label}</span>
                      <span className="mt-0.5 block text-micro text-grey-500">{a.hint}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {shownSections.length > 0 && (
            <div className="mt-5">
              <h3 className="text-micro font-semibold text-grey-500">Sections</h3>
              <ul className="mt-2 overflow-hidden rounded-[1rem] bg-white/70">
                {shownSections.map((s) => (
                  <li key={s.href} className="border-b border-grey-950/5 last:border-0">
                    <Link href={s.href} onClick={close} className="flex min-h-12 items-center justify-between px-4 text-ui hover:bg-grey-950/[0.03]">
                      {s.label}
                      <span aria-hidden="true" className="text-grey-300">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {q && shownActions.length === 0 && shownSections.length === 0 && (
            <p className={cn("mt-6 text-center text-small text-grey-500")}>Nothing matches “{query}”. Try a section name, like Finance or Calendar.</p>
          )}
        </div>
      </dialog>
    </>
  );
}
