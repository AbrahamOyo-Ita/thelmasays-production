"use client";

import { useEffect } from "react";
import { frames, scrub, type ClientErrorKind } from "@/lib/error-scrub";
import type { ClientErrorReport } from "@/lib/error-report"; // type only: erased, so Zod stays out of the page

let sent = 0;
const MAX_PER_PAGE = 5;

/** Send one browser error to /api/errors, scrubbed of personal data. Safe to call from any error boundary. */
export function reportClientError(kind: ClientErrorKind, error: unknown, digest?: string): void {
  if (typeof window === "undefined" || sent >= MAX_PER_PAGE) return;
  sent += 1;
  const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Non-error thrown");
  const report: ClientErrorReport = {
    kind,
    name: scrub(e.name || "Error", 80),
    message: scrub(e.message || ""),
    frames: frames(e.stack),
    path: location.pathname.slice(0, 200),
    ...(digest ? { digest: digest.slice(0, 80) } : {}),
  };
  const body = JSON.stringify(report);
  try {
    if (!navigator.sendBeacon?.("/api/errors", body)) {
      void fetch("/api/errors", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
    }
  } catch {
    // A reporter must never throw.
  }
}

/** Catches uncaught errors and unhandled promise rejections anywhere on the page. Renders nothing. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      // Cross-origin script errors arrive as "Script error." with no detail: nothing useful to send.
      if (!ev.error && /^Script error\.?$/.test(ev.message)) return;
      reportClientError("error", ev.error ?? ev.message);
    };
    const onRejection = (ev: PromiseRejectionEvent) => reportClientError("unhandledrejection", ev.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}

/** For error.tsx boundaries: report the error that the boundary caught, once. */
export function useReportBoundaryError(error: Error & { digest?: string }): void {
  useEffect(() => reportClientError("boundary", error, error.digest), [error]);
}
