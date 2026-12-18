import "server-only";
import { demoActivity, demoCollections, demoKpis, demoNeedsYou, demoNextUp, demoTrend, demoUnits } from "@/content/admin-demo";
import type { TodayData } from "./today-types";

/** Labelled demo for previews without a database (D-033). Never used when the database is connected. */
export function demoToday(): TodayData {
  const c = demoCollections;
  return {
    mode: "demo",
    collections: { todayKobo: String(c.todayKobo), deltaPct: c.deltaPct, weekKobo: String(c.weekKobo), outstandingKobo: String(c.outstandingKobo) },
    kpis: demoKpis.map((k) => ({
      key: k.key,
      label: k.label,
      value: "valueKobo" in k ? String(k.valueKobo) : String(k.value),
      money: "valueKobo" in k,
      deltaPct: k.deltaPct,
      goodWhenDown: k.key === "overdue" || k.key === "outstanding",
      href: k.href,
      icon: k.icon,
      tone: k.tone,
    })),
    trend: {
      months: demoTrend.months,
      series: [
        { key: "collections", label: "Collections", kind: "naira", values: demoTrend.collections.map(String) },
        { key: "bookings", label: "Bookings", kind: "count", values: demoTrend.bookings.map(String) },
        { key: "enquiries", label: "Enquiries", kind: "count", values: demoTrend.enquiries.map(String) },
      ],
    },
    needsYou: demoNeedsYou.map((i) => ({ ...i, amountKobo: i.amountKobo?.toString() })),
    nextUp: demoNextUp.map((n) => ({ id: n.meta, time: n.time, title: n.title, meta: n.meta })),
    nextUpTitle: "Next up",
    activity: demoActivity.slice(0, 6).map((a, i) => ({ id: String(i), ...a })),
    units: demoUnits.map((u) => ({ slug: u.slug, name: u.name, short: u.short })),
  };
}
