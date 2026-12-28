"use client";

import { useState } from "react";

/** Opens the phone's share sheet (WhatsApp, Instagram, ...). Without one, copies the link and says so. */
export function ShareButton({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      await navigator.share({ title, url }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <>
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-white px-5 font-semibold text-burgundy-700 shadow-panel ring-1 ring-grey-200 transition-colors duration-[200ms] hover:bg-pink-50"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
        </svg>
        {copied ? "Link copied" : "Share with a friend"}
      </button>
      <span aria-live="polite" className="sr-only">{copied ? "Link copied" : ""}</span>
    </>
  );
}
