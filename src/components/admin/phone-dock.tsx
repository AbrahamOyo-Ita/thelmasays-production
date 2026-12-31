"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { AdminIcon } from "./icons";
import { adminTabs } from "./nav";

/**
 * D-080: the phone navigation. ThelmaSays is a voice, so Messages is a speech bubble of its own, set apart on the right
 * with the waiting count inside it (no badge stuck on an icon). The other sections share a quiet glass capsule: icons
 * only, and the current one rises as a white pill with its name (from 400 px; narrower phones keep the pill only).
 */
export function PhoneDock({ active, waiting, hidden }: { active: (href: string) => boolean; waiting: number; hidden: boolean }) {
  const sections = adminTabs.filter((t) => t.href !== "/admin/messages");
  const onMessages = active("/admin/messages");
  return (
    <nav aria-label="Admin tabs" className={cn("fixed inset-x-4 bottom-[max(0.875rem,env(safe-area-inset-bottom))] z-40 lg:hidden", hidden && "hidden")}>
      <div className="mx-auto flex max-w-md items-end gap-3">
        <ul className="glass-dock flex h-[3.75rem] min-w-0 flex-1 items-center justify-between rounded-pill px-1.5">
          {sections.map((t) => {
            const on = active(t.href);
            return (
              <li key={t.href} className={cn("flex", on && "min-w-0")}>
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  aria-label={on ? undefined : t.label}
                  onClick={() => navigator.vibrate?.(8)}
                  className={cn(
                    "flex h-12 items-center rounded-pill transition-[transform,color] duration-[200ms] active:scale-95",
                    on
                      ? "dock-current w-12 min-w-0 justify-center gap-2 bg-white text-grey-950 min-[400px]:w-auto min-[400px]:justify-start min-[400px]:pr-4 min-[400px]:pl-3.5 shadow-[0_1px_2px_rgb(17_17_19/0.06),0_8px_20px_-10px_rgb(63_11_28/0.35)]"
                      : "w-12 justify-center text-grey-500 hover:text-grey-950",
                  )}
                >
                  <AdminIcon name={t.icon} size={22} className={cn("shrink-0", on && "text-burgundy-700")} />
                  {on && <span className="dock-label sr-only truncate text-small font-semibold tracking-[-0.01em] min-[400px]:not-sr-only">{t.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>

        <Link
          href="/admin/messages"
          aria-current={onMessages ? "page" : undefined}
          aria-label={waiting ? `Messages, ${waiting} waiting` : "Messages"}
          onClick={() => navigator.vibrate?.(8)}
          className={cn(
            "speech-tab relative flex h-[3.75rem] shrink-0 items-center gap-2 rounded-[1.875rem] rounded-br-[0.625rem] bg-burgundy-900 pr-4 pl-4 text-pink-100 transition-transform duration-[200ms] active:scale-95",
            onMessages && "speech-tab-current",
          )}
        >
          <AdminIcon name="messages" size={24} className="shrink-0 text-pink-300" />
          {waiting > 0 ? (
            <span aria-hidden="true" className="grid h-7 min-w-7 place-items-center rounded-pill bg-pink-300 px-2 text-small leading-none font-bold text-burgundy-900 tabular-nums">
              {waiting > 99 ? "99+" : waiting}
            </span>
          ) : (
            <span aria-hidden="true" className="text-small font-semibold">Chats</span>
          )}
        </Link>
      </div>
    </nav>
  );
}
