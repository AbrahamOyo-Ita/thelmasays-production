import type { Status } from "@/components/ui/labels";
import type { IconName } from "@/components/admin/icons";

/** FND-ADM Today view (PRD section 14). Money is kobo as a string so it crosses to client components safely. */
export type TodayKpi = {
  key: string;
  label: string;
  /** Count, or kobo when money is true. */
  value: string;
  money: boolean;
  deltaPct: number | null;
  /** True when a fall is good news (overdue, outstanding). */
  goodWhenDown: boolean;
  href: string;
  icon: IconName;
  tone: "pink" | "burgundy";
};

export type TodayNeedsYou = {
  id: string;
  kind: string;
  unit: string;
  title: string;
  amountKobo?: string;
  status: { tone: Status; label: string };
  approvable: boolean;
  effect: string;
  href?: string;
};

export type TodayData = {
  mode: "demo" | "live";
  /** Null when the viewer has no finance.read anywhere: money panels are hidden, never zeroed. */
  collections: { todayKobo: string; deltaPct: number | null; weekKobo: string; outstandingKobo: string } | null;
  kpis: TodayKpi[];
  trend: {
    months: string[];
    series: { key: string; label: string; kind: "naira" | "count"; values: string[] }[];
  };
  needsYou: TodayNeedsYou[];
  nextUp: { id: string; time: string; title: string; meta: string; href?: string }[];
  nextUpTitle: string;
  activity: { id: string; at: string; text: string; unit: string; tone: Status }[];
  units: { slug: string; name: string; short: string }[];
};

/** Percent change, or null when there is nothing to compare against. */
export function pctChange(now: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) / before) * 100);
}

export function unitShort(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[1]![0]! : name.slice(0, 2)).toUpperCase();
}
