"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { adminSidebar, adminTabs } from "./nav";
import { AdminIcon } from "./icons";
import { Wordmark } from "@/components/public/wordmark";

/** Desktop: burgundy-900 sidebar. Mobile: bottom tab bar (PRD §6: Home, Inbox, Calendar, Finance, More). */
export function AdminShell({
  children,
  user,
  signOut,
}: {
  children: React.ReactNode;
  /** null in demo mode (no sign-in yet). */
  user: { name: string } | null;
  signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <div className="min-h-svh bg-white text-ui text-grey-950 lg:grid lg:grid-cols-[15rem_1fr]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-input focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <aside className="on-dark sticky top-0 hidden h-svh flex-col bg-burgundy-900 px-4 py-6 lg:flex">
        <Link href="/admin" className="px-3">
          <Wordmark tone="light" />
          <span className="mt-1 block text-micro text-pink-100">Business</span>
        </Link>
        <nav aria-label="Admin" className="mt-10">
          <ul className="space-y-0.5">
            {adminSidebar.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center rounded-input px-3 text-small font-medium transition-colors duration-[200ms]",
                    isActive(item.href) ? "bg-white/10 text-white" : "text-pink-100 hover:bg-white/5 hover:text-white",
                  )}
                >
                  {isActive(item.href) && <span aria-hidden="true" className="mr-2.5 h-4 w-0.5 rounded-pill bg-pink-300" />}
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {user ? (
          <div className="mt-auto flex flex-col gap-2 rounded-card bg-white/5 p-3">
            <p className="truncate text-small font-semibold text-white">{user.name}</p>
            <form action={signOut}>
              <button type="submit" className="min-h-10 text-small font-semibold text-pink-100 underline-offset-4 hover:text-white hover:underline">
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-auto rounded-card bg-white/5 p-3 text-micro text-pink-100">Preview. Demo data only until sign-in is connected.</div>
        )}
      </aside>

      <div className="flex min-h-svh flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <main id="admin-main" className="flex-1">
          {children}
        </main>
      </div>

      <nav aria-label="Admin tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-grey-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="grid grid-cols-5">
          {adminTabs.map((t) => {
            const active = isActive(t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("flex min-h-[4.5rem] flex-col items-center justify-center gap-1 text-micro font-semibold", active ? "text-burgundy-700" : "text-grey-500")}>
                  <AdminIcon name={t.icon} />
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
