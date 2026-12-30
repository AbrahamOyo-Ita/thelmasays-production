"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { adminRail, adminRailFooter, adminTabs, adminTopTabs, isActivePath } from "./nav";
import { AdminIcon, type IconName } from "./icons";
import { NotificationBell } from "./inbox/notification-bell";
import { QuickActions } from "./quick-actions";
import { useMessagesUnread } from "./messages/use-unread";

/**
 * D-032 dashboard shell, in glass (D-064). A soft pink and burgundy light behind everything; frosted header,
 * rail and tab bar; a segmented control whose thumb slides between sections; a floating glass tab bar on
 * phones (Home, Messages, Inbox, Calendar, More; D-078); Quick actions (Cmd+K) one tap away.
 */
export function AdminShell({
  children,
  user,
  signOut,
  unread = null,
  messagesUnread = null,
}: {
  children: React.ReactNode;
  /** null in demo mode (no sign-in yet). */
  user: { name: string } | null;
  signOut: () => Promise<void>;
  /** Unread notifications for the bell; null when unknown. */
  unread?: number | null;
  /** Chats waiting for a reply (D-078); null when unknown. */
  messagesUnread?: number | null;
}) {
  const pathname = usePathname();
  const waiting = useMessagesUnread(messagesUnread);
  const badge = (href: string) => (href === "/admin/messages" && waiting ? waiting : 0);
  // Inside one chat on a phone the composer owns the bottom of the screen, like WhatsApp: the tab bar steps aside.
  const inChat = /^\/admin\/messages\/[^/]+/.test(pathname);
  const active = (href: string) => isActivePath(pathname, href);
  const initials = (user?.name ?? "Thelma")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="admin-app relative min-h-svh text-ui text-grey-950">
      <div aria-hidden="true" className="admin-aurora" />
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-pill focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>

      <header className="admin-bar sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-[1536px] items-center gap-4 px-4 md:h-[4.5rem] md:px-6">
          <Link href="/admin" className="flex shrink-0 items-center gap-2.5 rounded-pill pr-2">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-[0.8rem] bg-burgundy-900 font-serif text-[1.5rem] text-pink-300 italic shadow-[0_6px_16px_-6px_rgb(63_11_28/0.6)]">
              t
            </span>
            <span className="sr-only leading-tight sm:not-sr-only sm:block">
              <span className="block text-[1.0625rem] font-semibold tracking-[-0.035em]">ThelmaSays</span>
              <span className="block text-micro text-grey-500">Business</span>
            </span>
          </Link>

          <nav aria-label="Main" className="mx-auto hidden md:block">
            <Segmented items={adminTopTabs} active={active} badge={badge} />
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {!user && (
              <span className="glass-button hidden rounded-pill px-3 py-1.5 text-micro font-semibold text-grey-700 lg:inline">Preview with demo data</span>
            )}
            <QuickActions />
            <NotificationBell initial={unread} />
            <RoundLink href="/admin/settings" label="Settings" icon="settings" className="hidden sm:grid" />
            <Link
              href="/admin/more"
              className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-pink-300 to-pink-500 text-small font-bold text-white ring-2 ring-white/80 shadow-[0_6px_16px_-6px_rgb(224_90_138/0.7)] transition-transform duration-[200ms] hover:scale-105"
            >
              <span aria-hidden="true">{initials}</span>
              <span className="sr-only">{user ? `${user.name}, account and more` : "Account and more"}</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="relative mx-auto flex max-w-[1536px] gap-6 px-4 md:px-6">
        <aside aria-label="Sections" className="sticky top-[5.5rem] hidden h-[calc(100svh-7rem)] w-16 shrink-0 flex-col justify-between lg:flex">
          <nav aria-label="All sections">
            <ul className="glass-rail flex flex-col items-center gap-1.5 rounded-pill p-2.5">
              {adminRail.map((i) => (
                <RailItem key={i.href} href={i.href} label={i.label} icon={i.icon} current={active(i.href)} badge={badge(i.href)} />
              ))}
            </ul>
          </nav>
          <ul className="glass-rail flex flex-col items-center gap-1.5 rounded-pill p-2.5">
            {adminRailFooter.map((i) => (
              <RailItem key={i.href} href={i.href} label={i.label} icon={i.icon} current={active(i.href)} />
            ))}
            {user && (
              <li>
                <form action={signOut}>
                  <button type="submit" aria-label="Sign out" className="group relative grid size-11 place-items-center rounded-tile text-grey-500 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-grey-950">
                    <AdminIcon name="signout" size={22} />
                    <Tip>Sign out</Tip>
                  </button>
                </form>
              </li>
            )}
          </ul>
        </aside>

        <main id="admin-main" className={cn("relative min-w-0 flex-1 lg:pb-10", !inChat && "pb-[calc(6.5rem+env(safe-area-inset-bottom))]")}>
          {children}
        </main>
      </div>

      <nav aria-label="Admin tabs" className={cn("fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 lg:hidden", inChat && "hidden")}>
        <ul className="glass-dock relative mx-auto grid max-w-md grid-cols-5 rounded-pill p-1.5">
          <TabThumb index={adminTabs.findIndex((t) => active(t.href))} count={adminTabs.length} className="bg-burgundy-900 shadow-[0_8px_20px_-8px_rgb(63_11_28/0.7)]" />
          {adminTabs.map((t) => {
            const on = active(t.href);
            return (
              <li key={t.href} className="relative">
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  onClick={() => navigator.vibrate?.(8)}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-pill text-[0.6875rem] font-semibold transition-[color,transform] duration-[200ms] active:scale-90",
                    on ? "text-pink-100" : "text-grey-700",
                  )}
                >
                  <span className="relative">
                    <AdminIcon name={t.icon} size={22} className={on ? "text-pink-300" : undefined} />
                    <Count n={badge(t.href)} className="absolute -top-1.5 left-3.5" />
                  </span>
                  {t.label}
                  {badge(t.href) > 0 && <span className="sr-only">, {badge(t.href)} waiting</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** The moving part of a segmented control: equal-width segments, so the thumb slides by its own width. */
function TabThumb({ index, count, className }: { index: number; count: number; className?: string }) {
  if (index < 0) return null;
  return (
    <span
      aria-hidden="true"
      className={cn("tab-thumb absolute top-1.5 bottom-1.5 left-1.5 rounded-pill", className)}
      style={{ width: `calc((100% - 0.75rem) / ${count})`, transform: `translateX(${index * 100}%)` }}
    />
  );
}

/** Unread count bubble: pink, white ring, tabular figures. Hidden at zero. */
function Count({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span aria-hidden="true" className={cn("grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-pill bg-burgundy-700 px-1 text-[0.625rem] leading-none font-bold text-white tabular-nums ring-2 ring-white", className)}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

function Segmented({ items, active, badge }: { items: readonly { label: string; href: string }[]; active: (href: string) => boolean; badge: (href: string) => number }) {
  return (
    <ul className="segmented relative grid rounded-pill p-1.5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      <TabThumb index={items.findIndex((t) => active(t.href))} count={items.length} className="bg-white shadow-[0_1px_2px_rgb(17_17_19/0.08),0_6px_16px_-8px_rgb(63_11_28/0.3)]" />
      {items.map((t) => (
        <li key={t.href} className="relative">
          <Link
            href={t.href}
            aria-current={active(t.href) ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center justify-center rounded-pill px-5 text-small font-semibold whitespace-nowrap transition-colors duration-[200ms]",
              active(t.href) ? "text-grey-950" : "text-grey-700 hover:text-grey-950",
            )}
          >
            {t.label}
            {badge(t.href) > 0 && (
              <>
                <Count n={badge(t.href)} className="ml-1.5" />
                <span className="sr-only">, {badge(t.href)} waiting</span>
              </>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-x-1 -translate-y-1/2 rounded-pill bg-grey-950 px-3 py-1.5 text-micro font-semibold whitespace-nowrap text-white opacity-0 transition-[opacity,transform] duration-[200ms] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

function RailItem({ href, label, icon, current, badge = 0 }: { href: string; label: string; icon: IconName; current: boolean; badge?: number }) {
  return (
    <li>
      <Link
        href={href}
        aria-label={badge ? `${label}, ${badge} waiting` : label}
        aria-current={current ? "page" : undefined}
        className={cn(
          "group relative grid size-11 place-items-center rounded-tile transition-colors duration-[200ms]",
          current ? "bg-burgundy-900 text-pink-300" : "text-grey-500 hover:bg-grey-100 hover:text-grey-950",
        )}
      >
        <AdminIcon name={icon} size={22} />
        <Count n={badge} className="absolute top-0.5 right-0.5" />
        <Tip>{label}</Tip>
      </Link>
    </li>
  );
}

function RoundLink({ href, label, icon, className }: { href: string; label: string; icon: IconName; className?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn("glass-button relative grid size-11 place-items-center rounded-full text-grey-700 transition-colors duration-[200ms] hover:text-grey-950", className)}
    >
      <AdminIcon name={icon} size={20} />
    </Link>
  );
}
