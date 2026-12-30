"use client";

import { useEffect, useState } from "react";

export const UNREAD_EVENT = "ts:messages-unread";

/** Chats waiting for a reply. Polls every 60 s while visible; the Messages screen pushes its own count straight away. */
export function useMessagesUnread(initial: number | null): number | null {
  const [n, setN] = useState(initial);
  useEffect(() => {
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch("/api/admin/messages/unread", { cache: "no-store" }).catch(() => null);
      const json = (await res?.json().catch(() => null)) as { unread?: number | null } | null;
      if (res?.ok && json && "unread" in json) setN(json.unread ?? null);
    };
    const onPush = (e: Event) => setN((e as CustomEvent<number>).detail);
    const timer = setInterval(load, 60_000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener(UNREAD_EVENT, onPush);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener(UNREAD_EVENT, onPush);
    };
  }, []);
  return n;
}
