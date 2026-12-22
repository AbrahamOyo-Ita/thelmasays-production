"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { adminFooterNav, adminSidebar, adminTabs, type IconName } from "./nav";
import { AdminIcon } from "./icons";
import { Wordmark } from "@/components/public/wordmark";

/**
 * Desktop: a deep burgundy panel lit from the top with pink, icon navigation in three groups and a sliding
 * active marker. Mobile: a floating tab bar (PRD §6: Home, Inbox, Calendar, Finance, More).
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);

  // The marker glides to the active item: transform only, 200 ms (admin motion rule).
  useLayoutEffect(() => {
    const m = marker.current;
    const el = nav.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!m) return;
    if (!el) {
      m.style.opacity = "0";
      return;
    }
    m.style.height = `${el.offsetHeight}px`;
    m.style.transform = `translateY(${el.offsetTop}px)`;
    m.style.opacity = "1";
    requestAnimationFrame(() => m.setAttribute("data-ready", ""));
  }, [pathname]);

  const item = (it: { label: string; href: string; icon: IconName }) => {
    const active = isActive(it.href);
    return (
      <li key={it.href}>
        <Link
          href={it.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative z-10 flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[0.9375rem] font-medium transition-colors duration-[200ms]",
            active ? "text-white" : "text-pink-100/75 hover:text-white",
          )}
        >
          <AdminIcon name={it.icon} size={20} className={cn("shrink-0 transition-colors duration-[200ms]", active ? "text-pink-300" : "text-pink-100/60 group-hover:text-pink-100")} />
          {it.label}
        </Link>
      </li>
    );
  };

  return (
    <div className="min-h-svh bg-porcelain text-ui text-grey-950 lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-input focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>

      <aside className="on-dark admin-panel sticky top-0 hidden h-svh flex-col overflow-hidden px-4 pt-7 pb-4 lg:flex">
        <Link href="/admin" className="relative flex items-center gap-3 rounded-input px-2 py-1">
          <span aria-hidden="true" className="admin-arch-mark relative grid h-11 w-9 place-items-center overflow-hidden rounded-t-full pt-1.5">
            <em className="serif-em text-[1.25rem] leading-none">T</em>
          </span>
          <span>
            <Wordmark tone="light" />
            <span className="mt-0.5 block text-micro text-pink-100/70">Business</span>
          </span>
        </Link>

        <nav ref={nav} aria-label="Admin" className="relative mt-9 flex-1">
          <span ref={marker} aria-hidden="true" className="admin-marker pointer-events-none absolute inset-x-0 top-0 rounded-[10px] opacity-0">
            <span className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-pink-300" />
          </span>
          {adminSidebar.map((group, i) => (
            <ul key={i} className={cn("flex flex-col gap-0.5", i > 0 && "mt-5 border-t border-white/[0.07] pt-5")}>
              {group.map(item)}
            </ul>
          ))}
          <ul className="mt-5 flex flex-col gap-0.5 border-t border-white/[0.07] pt-5">
            {item(adminFooterNav)}
            <li>
              <a href="/" target="_blank" rel="noopener" className="group flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[0.9375rem] font-medium text-pink-100/75 transition-colors duration-[200ms] hover:text-white">
                <AdminIcon name="site" size={20} className="shrink-0 text-pink-100/60 group-hover:text-pink-100" />
                View the website
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          </ul>
        </nav>

        <div className="admin-glass relative mt-6 flex items-center gap-3 rounded-[14px] p-2.5">
          <span className="relative h-11 w-9 shrink-0 overflow-hidden rounded-t-full rounded-b-[6px] bg-burgundy-700">
            <Image src="/images/thelma/hero.jpg" alt="" fill sizes="36px" className="object-cover" style={{ objectPosition: "50% 18%" }} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-semibold text-white">Thelma Benson</span>
            <span className="block truncate text-micro text-pink-100/70">Owner, preview with demo data</span>
          </span>
        </div>
      </aside>

      <div className="flex min-h-svh min-w-0 flex-col pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <main id="admin-main" className="flex-1">
          {children}
        </main>
      </div>

      <nav aria-label="Admin tabs" className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 rounded-[22px] border border-white/70 bg-white/85 shadow-[var(--shadow-overlay)] backdrop-blur-xl lg:hidden">
        <ul className="grid grid-cols-5 p-1.5">
          {adminTabs.map((t) => {
            const active = isActive(t.href);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[16px] text-micro font-semibold transition-colors duration-[200ms]",
                    active ? "bg-pink-50 text-burgundy-700" : "text-grey-500",
                  )}
                >
                  <AdminIcon name={t.icon} size={22} />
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
