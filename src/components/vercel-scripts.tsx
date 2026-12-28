"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/** Vercel Web Analytics (cookieless page views and events) and Speed Insights (real-visitor Web Vitals). */
export default function VercelScripts() {
  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  );
}
