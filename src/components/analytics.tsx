"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { ctaIdForHref, track, unitForPath, type AnalyticsEvent, type AnalyticsEvents, type FormId, type Unit } from "@/lib/analytics";

// Loaded as its own chunk, after hydration and only on Vercel, so it never adds to first paint.
const VercelScripts = dynamic(() => import("./vercel-scripts"), { ssr: false });

/**
 * PRD section 22. The Vercel scripts load only on a Vercel deployment (`enabled`), so local runs and CI make no
 * requests to `/_vercel/*`. The listeners always run: they send through `window.va`, which exists only when the
 * script loaded, so elsewhere they do nothing.
 *
 * - cta_clicked: any link marked `data-cta` (every ButtonLink), with the business its target belongs to.
 * - form_started: the first focus inside a `form[data-track-form]`, once per form on the page.
 */
export function SiteAnalytics({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    const started = new WeakSet<HTMLFormElement>();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[data-cta]");
      if (!(a instanceof HTMLAnchorElement)) return;
      const href = a.getAttribute("href") ?? "";
      void track("cta_clicked", { unit: unitForPath(href), cta_id: ctaIdForHref(href), page: location.pathname.toLowerCase() });
    };
    const onFocus = (e: FocusEvent) => {
      const form = (e.target as Element | null)?.closest?.("form[data-track-form]");
      if (!(form instanceof HTMLFormElement) || started.has(form)) return;
      started.add(form);
      void track("form_started", { form_id: form.dataset.trackForm as FormId, unit: (form.dataset.unit ?? "site") as Unit });
    };
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("focusin", onFocus);
    };
  }, []);

  return enabled ? <VercelScripts /> : null;
}

/** Sends one event when it first renders: put it in a success screen or on a page whose view is the event. */
export function TrackEvent<E extends AnalyticsEvent>({ event, props }: { event: E; props: AnalyticsEvents[E] }) {
  const sent = useRef(false);
  const key = JSON.stringify(props);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void track(event, JSON.parse(key) as AnalyticsEvents[E]);
  }, [event, key]);
  return null;
}
