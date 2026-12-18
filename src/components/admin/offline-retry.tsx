"use client";

import { useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/button";

const noop = () => () => {};
const readLast = () => {
  try {
    return localStorage.getItem("ts.admin.lastSync");
  } catch {
    return null;
  }
};

export function OfflineRetry() {
  const last = useSyncExternalStore(noop, readLast, () => null);
  return (
    <>
      {last && <p className="mt-2 text-small text-grey-500">Last synced {last}</p>}
      {/* A full navigation (not a client route change) so the service worker can try the network again. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/admin" className={buttonClass("primary", "md", "mt-8")}>
        Try again
      </a>
    </>
  );
}
