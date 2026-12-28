"use client";

import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { primaryNav } from "@/lib/site";
import { cn } from "@/lib/cn";
import { ButtonLink } from "@/components/ui/button";
import { Wordmark } from "./wordmark";

/**
 * D-067 pill nav. One floating glass capsule: wordmark, links, "Get in touch". A soft pink thumb rests on the
 * current page and glides to whichever link is pointed at or focused (clip-path only, so it stays on the compositor).
 * Phones: the capsule keeps the wordmark and a menu button; the menu drops down as a rounded card beneath it.
 */
export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);

  // Close the menu on navigation (render-phase reset, no effect needed).
  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setOpen(false);
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  /** Moves the thumb onto a link, or hides it. `instant` skips the glide (first paint, resize). */
  const moveThumb = useCallback((target: HTMLElement | null, instant = false) => {
    const list = listRef.current;
    const thumb = thumbRef.current;
    if (!list || !thumb) return;
    if (!target) {
      thumb.style.opacity = "0";
      return;
    }
    const w = list.offsetWidth;
    const left = target.offsetLeft;
    const right = w - left - target.offsetWidth;
    if (instant) thumb.style.transition = "none";
    thumb.style.clipPath = `inset(0 ${right}px 0 ${left}px round 999px)`;
    thumb.style.opacity = "1";
    if (instant) {
      void thumb.offsetWidth;
      thumb.style.transition = "";
    }
  }, []);

  const activeLink = useCallback(() => listRef.current?.querySelector<HTMLElement>("a[aria-current='page']") ?? null, []);

  useLayoutEffect(() => {
    moveThumb(activeLink(), true);
  }, [pathname, moveThumb, activeLink]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !("ResizeObserver" in window)) return;
    const ro = new ResizeObserver(() => moveThumb(activeLink(), true));
    ro.observe(list);
    return () => ro.disconnect();
  }, [moveThumb, activeLink]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
      if (e.key === "Tab" && sheetRef.current) {
        const f = [toggleRef.current, ...sheetRef.current.querySelectorAll<HTMLElement>("a,button")].filter(Boolean) as HTMLElement[];
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 h-[var(--header-h)] pt-3 print:hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[60] focus:rounded-pill focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <div className="container-x">
        <div className={cn("nav-pill relative z-[61] mx-auto flex h-[3.75rem] max-w-[68rem] items-center justify-between gap-4 rounded-pill pr-2 pl-5", (scrolled || open) && "is-raised")}>
          <Link href="/" aria-label="ThelmaSays home" className="shrink-0 rounded-pill">
            <Wordmark />
          </Link>

          <nav
            ref={listRef}
            aria-label="Primary"
            className="relative hidden lg:block"
            onPointerLeave={() => moveThumb(activeLink())}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) moveThumb(activeLink());
            }}
          >
            <span ref={thumbRef} aria-hidden="true" className="nav-thumb" />
            <ul className="flex items-center">
              {primaryNav.map((item) => {
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onPointerEnter={(e) => moveThumb(e.currentTarget)}
                      onFocus={(e) => moveThumb(e.currentTarget)}
                      className={cn(
                        "relative flex min-h-11 items-center rounded-pill px-4 text-[0.9375rem] font-medium transition-colors duration-[200ms]",
                        active ? "text-burgundy-900" : "text-grey-700 hover:text-grey-950",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-1.5">
            <span className="hidden min-[30rem]:block">
              <ButtonLink href="/contact" arrow>
                Get in touch
              </ButtonLink>
            </span>
            <button
              ref={toggleRef}
              type="button"
              className="grid size-11 place-items-center rounded-full text-grey-950 transition-colors duration-[200ms] hover:bg-pink-50 lg:hidden"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((v) => !v)}
            >
              <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
              <span aria-hidden="true" className="relative block h-3 w-5">
                <span className={cn("absolute left-0 h-[1.5px] w-5 rounded-full bg-current transition-transform duration-[300ms] ease-out", open ? "top-1.5 rotate-45" : "top-0.5")} />
                <span className={cn("absolute left-0 h-[1.5px] w-5 rounded-full bg-current transition-transform duration-[300ms] ease-out", open ? "top-1.5 -rotate-45" : "top-2.5")} />
              </span>
            </button>
          </div>
        </div>
      </div>

      {open && <div aria-hidden="true" className="menu-scrim fixed inset-0 z-[55] lg:hidden" onClick={() => setOpen(false)} />}
      <div id="mobile-nav" ref={sheetRef} hidden={!open} className="menu-card fixed inset-x-3 top-[calc(var(--header-h)+0.5rem)] z-[60] max-h-[calc(100svh-var(--header-h)-1.5rem)] overflow-y-auto rounded-[1.75rem] bg-white p-2 lg:hidden">
        <nav aria-label="Mobile">
          <ul className="flex flex-col">
            {primaryNav.map((item, i) => {
              const active = isActive(item.href);
              return (
                <li key={item.href} className="menu-item" style={{ ["--i" as string]: i }}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-14 items-center justify-between rounded-[1.25rem] px-4 text-[1.375rem] font-semibold tracking-[-0.02em] transition-colors duration-[200ms]",
                      active ? "bg-pink-50 text-burgundy-900" : "text-grey-950 hover:bg-grey-100",
                    )}
                  >
                    {item.label}
                    <span aria-hidden="true" className={cn("grid size-9 place-items-center rounded-full", active ? "bg-burgundy-700 text-white" : "bg-grey-100 text-grey-700")}>
                      <svg width="14" height="14" viewBox="0 0 16 16" className="-rotate-45"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <ButtonLink href="/contact" size="lg" arrow className="mt-2 w-full">
            Get in touch
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
