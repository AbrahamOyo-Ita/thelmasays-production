"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { adminRail, adminRailFooter, adminTabs, adminTopTabs, isActivePath } from "./nav";
import { AdminIcon, type IconName } from "./icons";

/**
 * D-032 dashboard shell. Soft grey canvas, a floating white icon rail (desktop), centred pill tabs,
 * round icon buttons, and a floating tab bar on phones (PRD §6: Home, Inbox, Calendar, Finance, More).
 */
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
  const active = (href: string) => isActivePath(pathname, href);
  const initials = (user?.name ?? "Thelma")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-svh bg-grey-100 text-ui text-grey-950">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-pill focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 bg-grey-100/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1536px] items-center gap-4 px-4 md:h-[4.5rem] md:px-6">
          <Link href="/admin" className="flex shrink-0 items-center gap-2.5 rounded-pill pr-2">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-tile bg-burgundy-900 font-display text-[1.375rem] text-pink-300 italic">
              t
            </span>
            <span className="sr-only leading-tight sm:not-sr-only sm:block">
              <span className="block font-display text-[1.0625rem] tracking-[-0.01em]">ThelmaSays</span>
              <span className="block text-micro text-grey-500">Business</span>
            </span>
          </Link>

          <nav aria-label="Main" className="mx-auto hidden md:block">
            <ul className="flex items-center gap-1 rounded-pill bg-white/70 p-1 shadow-panel">
              {adminTopTabs.map((t) => (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    aria-current={active(t.href) ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms]",
                      active(t.href) ? "bg-grey-950 text-white" : "text-grey-700 hover:bg-grey-100 hover:text-grey-950",
                    )}
                  >
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {!user && (
              <span className="hidden rounded-pill bg-white px-3 py-1.5 text-micro font-semibold text-grey-700 lg:inline">Preview · demo data</span>
            )}
            <RoundLink href="/admin/inbox" label="Notifications" icon="bell" dot />
            <RoundLink href="/admin/settings" label="Settings" icon="settings" className="hidden sm:grid" />
            <Link
              href="/admin/more"
              className="grid size-11 place-items-center rounded-full bg-pink-300 text-small font-bold text-burgundy-900 ring-4 ring-white transition-transform duration-[200ms] hover:scale-105"
            >
              <span aria-hidden="true">{initials}</span>
              <span className="sr-only">{user ? `${user.name}, account and more` : "Account and more"}</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1536px] gap-6 px-4 md:px-6">
        <aside aria-label="Sections" className="sticky top-[5.5rem] hidden h-[calc(100svh-7rem)] w-16 shrink-0 flex-col justify-between lg:flex">
          <nav aria-label="All sections">
            <ul className="flex flex-col items-center gap-1.5 rounded-pill bg-white p-2.5 shadow-panel">
              {adminRail.map((i) => (
                <RailItem key={i.href} href={i.href} label={i.label} icon={i.icon} current={active(i.href)} />
              ))}
            </ul>
          </nav>
          <ul className="flex flex-col items-center gap-1.5 rounded-pill bg-white p-2.5 shadow-panel">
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

        <main id="admin-main" className="min-w-0 flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10">
          {children}
        </main>
      </div>

      <nav aria-label="Admin tabs" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 lg:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5 rounded-pill bg-white p-1.5 shadow-overlay">
          {adminTabs.map((t) => {
            const on = active(t.href);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-pill text-[0.6875rem] font-semibold transition-colors duration-[200ms]",
                    on ? "bg-burgundy-900 text-pink-100" : "text-grey-500",
                  )}
                >
                  <AdminIcon name={t.icon} size={22} className={on ? "text-pink-300" : undefined} />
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

function RailItem({ href, label, icon, current }: { href: string; label: string; icon: IconName; current: boolean }) {
  return (
    <li>
      <Link
        href={href}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        className={cn(
          "group relative grid size-11 place-items-center rounded-tile transition-colors duration-[200ms]",
          current ? "bg-burgundy-900 text-pink-300" : "text-grey-500 hover:bg-grey-100 hover:text-grey-950",
        )}
      >
        <AdminIcon name={icon} size={22} />
        <Tip>{label}</Tip>
      </Link>
    </li>
  );
}

function RoundLink({ href, label, icon, dot, className }: { href: string; label: string; icon: IconName; dot?: boolean; className?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn("relative grid size-11 place-items-center rounded-full bg-white text-grey-700 shadow-panel transition-colors duration-[200ms] hover:text-grey-950", className)}
    >
      <AdminIcon name={icon} size={20} />
      {dot && <span aria-hidden="true" className="absolute top-2.5 right-3 size-2 rounded-full bg-pink-500 ring-2 ring-white" />}
    </Link>
  );
}
