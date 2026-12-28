"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { inboxPulseAction, type InboxPulse } from "@/app/admin/(app)/inbox/actions";
import { AdminIcon } from "../icons";

const noop = () => () => {};

type Banner = NonNullable<InboxPulse["latest"]> & { demo: boolean };

/**
 * Unread count, refreshed on navigation and every minute while the app is visible (D-035).
 * D-064: when a new alert arrives while the app is open, an iOS-style glass banner drops from the top
 * for six seconds. Calm: no sound; a short vibration only for Critical alerts on phones that support it.
 * The demo admin shows one sample banner per session so the behaviour can be reviewed.
 * The banner is portalled to <body>: inside the blurred header its own blur would only see the header.
 */
export function NotificationBell({ initial }: { initial: number | null }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initial);
  const [banner, setBanner] = useState<Banner | null>(null);
  const known = useRef<number | null>(initial);
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      inboxPulseAction()
        .then((p) => {
          if (!alive) return;
          setCount(p.unread);
          const before = known.current;
          known.current = p.unread;
          const arrived = p.unread !== null && before !== null && p.unread > before;
          let demoFirst = false;
          if (p.demo) {
            try {
              demoFirst = !sessionStorage.getItem("ts-demo-banner");
              if (demoFirst) sessionStorage.setItem("ts-demo-banner", "1");
            } catch {}
          }
          if (p.latest && (arrived || demoFirst) && pathname !== "/admin/inbox") {
            setBanner({ ...p.latest, demo: p.demo });
            if (p.latest.priority === "critical") navigator.vibrate?.([12, 40, 12]);
          }
        })
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 6000);
    return () => window.clearTimeout(t);
  }, [banner]);

  const label = count ? `Notifications, ${count} unread` : "Notifications";
  return (
    <>
      <Link
        href="/admin/inbox"
        aria-label={label}
        className="glass-button relative grid size-11 place-items-center rounded-full text-grey-700 transition-colors duration-[200ms] hover:text-grey-950"
      >
        <AdminIcon name="bell" size={20} />
        {count ? (
          <span
            aria-hidden="true"
            className="tabular absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-pill bg-burgundy-700 px-1 text-[0.6875rem] font-bold text-white ring-2 ring-white"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>

      {mounted &&
        createPortal(
          <div
            aria-live="polite"
            role="status"
            className="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-[70] flex justify-center px-3 lg:top-20 lg:justify-end lg:px-6"
          >
            <AnimatePresence>
              {banner && (
                <m.div
                  key={banner.id}
                  initial={{ opacity: 0, y: -24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -16, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="glass-sheet pointer-events-auto relative flex w-full max-w-md items-start gap-3 rounded-[1.375rem] p-3 pr-10"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-[0.75rem] bg-burgundy-900 font-serif text-[1.25rem] text-pink-300 italic"
                  >
                    t
                  </span>
                  <Link
                    href="/admin/inbox"
                    onClick={() => setBanner(null)}
                    className="min-w-0 flex-1 rounded-input"
                  >
                    <span className="flex items-center justify-between gap-2 text-micro text-grey-500">
                      <span>
                        ThelmaSays{banner.unitName ? `, ${banner.unitName}` : ""}
                        {banner.demo ? " (demo)" : ""}
                      </span>
                      <span>now</span>
                    </span>
                    <span className="mt-0.5 block truncate text-small font-semibold text-grey-950">
                      {banner.title}
                    </span>
                    <span className="block truncate text-small text-grey-700">{banner.body}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setBanner(null)}
                    aria-label="Dismiss alert"
                    className="absolute top-0.5 right-0.5 grid size-11 place-items-center rounded-full text-grey-500 hover:bg-grey-950/5 hover:text-grey-950"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </m.div>
              )}
            </AnimatePresence>
          </div>,
          document.body,
        )}
    </>
  );
}
