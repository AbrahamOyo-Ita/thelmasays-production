"use client";

import { useTransition } from "react";
import { markAllReadAction } from "@/app/admin/(app)/inbox/actions";

export function MarkAllRead() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => markAllReadAction())}
      className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold shadow-panel hover:text-burgundy-700 disabled:opacity-60"
    >
      {pending ? "Marking…" : "Mark all read"}
    </button>
  );
}
