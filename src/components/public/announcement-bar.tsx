"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type A = { message: string; href: string | null; label: string | null; endsAt: string };

/**
 * WEB-013: one live banner at a time. It sits at the bottom of the screen so it never pushes the page (no layout shift),
 * and a visitor who closes it does not see that banner again.
 */
export function AnnouncementBar() {
  const [a, setA] = useState<A | null>(null);
  useEffect(() => {
    let off = false;
    fetch("/api/announcement")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { announcement: A | null } | null) => {
        const x = d?.announcement;
        if (!off && x && localStorage.getItem("ts-banner") !== x.message + x.endsAt) setA(x);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  if (!a) return null;
  const close = () => {
    localStorage.setItem("ts-banner", a.message + a.endsAt);
    setA(null);
  };
  return (
    <aside aria-label="Announcement" className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl items-center gap-3 rounded-card bg-burgundy-900 py-2 pr-2 pl-5 text-small text-white shadow-overlay print:hidden">
      <p className="min-w-0 flex-1">
        {a.message}
        {a.href && a.label && (
          <>
            {" "}
            <Link href={a.href} className="font-semibold text-pink-300 underline underline-offset-4 hover:text-white">{a.label}</Link>
          </>
        )}
      </p>
      <button type="button" onClick={close} aria-label="Close announcement" className="grid size-11 shrink-0 place-items-center rounded-input text-pink-100 hover:bg-white/10 hover:text-white">
        <span aria-hidden="true" className="text-[1.25rem] leading-none">×</span>
      </button>
    </aside>
  );
}
