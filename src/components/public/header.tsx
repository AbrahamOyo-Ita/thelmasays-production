"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { primaryNav } from "@/lib/site";
import { cn } from "@/lib/cn";
import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";
import { Wordmark } from "./wordmark";

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Close the menu on navigation (render-phase reset, no effect needed).
  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setOpen(false);
  }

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
    <header
      className={cn(
        "sticky top-[var(--frame)] z-50 transition-[background-color,box-shadow] duration-[450ms] ease-out print:hidden",
        scrolled && !open ? "bg-white/85 shadow-[0_1px_0_var(--color-grey-200)] backdrop-blur-md" : "bg-transparent",
      )}
    >
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[60] focus:rounded-input focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <div className="container-x flex h-[var(--header-h)] items-center justify-between gap-6">
        <Link href="/" aria-label="ThelmaSays home" className={cn("relative z-[61] rounded-input", open && "[&_span]:text-white")}>
          <Wordmark tone={open ? "light" : "dark"} />
        </Link>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {primaryNav.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative rounded-input px-3 py-2 text-[0.9375rem] font-medium transition-colors duration-[200ms]",
                      active ? "text-burgundy-700" : "text-grey-700 hover:text-grey-950",
                      "after:absolute after:inset-x-3 after:bottom-1 after:h-px after:origin-left after:bg-pink-500 after:transition-transform after:duration-[450ms] after:ease-out",
                      active ? "after:scale-x-100" : "after:scale-x-0 hover:after:scale-x-100",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden min-[25rem]:block">
            <Magnetic>
              <ButtonLink href="/contact" variant={open ? "inverse" : "primary"} arrow className="relative z-[61]">
                Get in touch
              </ButtonLink>
            </Magnetic>
          </div>
          <button
            ref={toggleRef}
            type="button"
            className={cn("relative z-[61] grid size-11 place-items-center rounded-input lg:hidden", open ? "text-white" : "text-grey-950")}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
            <span aria-hidden="true" className="relative block h-3 w-6">
              <span className={cn("absolute left-0 h-px w-6 bg-current transition-transform duration-[450ms] ease-out", open ? "top-1.5 rotate-45" : "top-0")} />
              <span className={cn("absolute left-0 h-px w-6 bg-current transition-transform duration-[450ms] ease-out", open ? "top-1.5 -rotate-45" : "top-3")} />
            </span>
          </button>
        </div>
      </div>

      <div
        id="mobile-nav"
        ref={sheetRef}
        hidden={!open}
        className="on-dark fixed inset-0 z-[55] overflow-y-auto bg-burgundy-900 pt-[calc(var(--header-h)+2rem)] pb-10 lg:hidden"
      >
        <nav aria-label="Mobile" className="container-x">
          <ul className="flex flex-col">
            {primaryNav.map((item) => (
              <li key={item.href} className="border-b border-white/10">
                <Link href={item.href} className="flex items-baseline justify-between py-4 font-display text-[2.25rem] leading-tight text-white">
                  {item.label}
                  <span aria-hidden="true" className="text-pink-300">↗</span>
                </Link>
              </li>
            ))}
          </ul>
          <ButtonLink href="/contact" variant="inverse" size="lg" arrow className="mt-10 w-full">
            Get in touch
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
