"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { unreadCountAction } from "@/app/admin/(app)/inbox/actions";
import { AdminIcon } from "../icons";

/** Unread count, refreshed on navigation and every minute while the app is visible. Calm: no sound, no motion. */
export function NotificationBell({ initial }: { initial: number | null }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initial);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      unreadCountAction().then((n) => alive && setCount(n)).catch(() => {});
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

  const label = count ? `Notifications, ${count} unread` : "Notifications";
  return (
    <Link
      href="/admin/inbox"
      aria-label={label}
      className="relative grid size-11 place-items-center rounded-full bg-white text-grey-700 shadow-panel transition-colors duration-[200ms] hover:text-grey-950"
    >
      <AdminIcon name="bell" size={20} />
      {count ? (
        <span aria-hidden="true" className="tabular absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-pill bg-burgundy-700 px-1 text-[0.6875rem] font-bold text-white ring-2 ring-grey-100">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
