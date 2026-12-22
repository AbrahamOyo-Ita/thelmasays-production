"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { accountSignOutAction } from "@/app/account/(auth)/actions";
import { AdminIcon } from "@/components/admin/icons";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/account", label: "Overview", icon: "home" as const },
  { href: "/account/notifications", label: "Updates", icon: "bell" as const },
];

/** D-032 calm canvas for customers: soft grey, white panels, one pill nav. */
export function AccountShell({ name, unread, live, children }: { name: string | null; unread: number; live: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const initials = (name ?? "You").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="min-h-svh bg-grey-100 text-ui text-grey-950">
      <a href="#account-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-pill focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 bg-grey-100/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 md:h-[4.5rem] md:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-pill pr-2">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-tile bg-burgundy-900 font-display text-[1.375rem] text-pink-300 italic">t</span>
            <span className="sr-only leading-tight sm:not-sr-only sm:block">
              <span className="block font-display text-[1.0625rem] tracking-[-0.01em]">ThelmaSays</span>
              <span className="block text-micro text-grey-500">Your account</span>
            </span>
          </Link>
          <nav aria-label="Account" className="mx-auto">
            <ul className="flex items-center gap-1 rounded-pill bg-white/80 p-1 shadow-panel">
              {TABS.map((t) => {
                const on = t.href === "/account" ? path === "/account" : path.startsWith(t.href);
                return (
                  <li key={t.href}>
                    <Link
                      href={t.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-2 rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms]",
                        on ? "bg-grey-950 text-white" : "text-grey-700 hover:bg-grey-100 hover:text-grey-950",
                      )}
                    >
                      <AdminIcon name={t.icon} size={18} className="hidden sm:block" />
                      {t.label}
                      {t.icon === "bell" && unread > 0 && (
                        <span className={cn("tabular grid min-w-5 place-items-center rounded-pill px-1.5 text-micro font-bold", on ? "bg-pink-300 text-burgundy-900" : "bg-burgundy-700 text-white")}>
                          {unread > 99 ? "99+" : unread}
                          <span className="sr-only"> unread</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="hidden size-11 place-items-center rounded-full bg-pink-300 text-small font-bold text-burgundy-900 ring-4 ring-white sm:grid">
              {initials}
            </span>
            {live && (
              <form action={accountSignOutAction}>
                <button type="submit" className="grid size-11 place-items-center rounded-full bg-white text-grey-700 shadow-panel transition-colors duration-[200ms] hover:text-grey-950" aria-label="Sign out">
                  <AdminIcon name="signout" size={20} />
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main id="account-main" className="mx-auto max-w-[1280px] px-4 pt-4 pb-16 md:px-6 md:pt-8">
        {children}
      </main>
    </div>
  );
}
