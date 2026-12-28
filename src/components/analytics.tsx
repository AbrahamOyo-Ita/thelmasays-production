"use client";

import { useEffect, useRef } from "react";
import { track, type AnalyticsEvent, type AnalyticsEvents } from "@/lib/analytics";

// Site-wide listeners (cta_clicked, form_started) run before first paint: see src/lib/observability-bootstrap.ts.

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
