"use client";
import { useState, useTransition } from "react";
import { rotateCalendarFeed, type FeedState } from "@/app/admin/(app)/calendar/actions";

export function CalendarFeedForm() {
  const [state, setState] = useState<FeedState>(null);
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  return <div className="mt-4"><button type="button" disabled={pending} onClick={() => start(async () => {
    setState(await rotateCalendarFeed()); setCopied(false);
  })} className="min-h-11 rounded-pill bg-burgundy-700 px-5 text-small font-semibold text-white">
    {pending ? "Rotating…" : "Create or rotate feed URL"}</button>
    {state && <p role="status" className={`mt-3 text-small ${state.ok ? "text-success-700" : "text-danger-700"}`}>{state.message}</p>}
    {state?.path && <div className="mt-3 flex flex-wrap items-center gap-2"><code className="break-all rounded-card bg-grey-100 p-2 text-micro">{state.path}</code>
      <button type="button" onClick={async () => {
        await navigator.clipboard.writeText(new URL(state.path!, window.location.origin).toString()); setCopied(true);
      }} className="min-h-11 rounded-pill border border-grey-300 px-4 text-small font-semibold">{copied ? "Copied" : "Copy full URL"}</button></div>}
  </div>;
}
