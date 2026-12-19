import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";
import { formatNaira } from "@/lib/money";

/** R3 reports (D-044): every figure comes from rpt.metric_definitions, as the signed-in person. Null means not visible to them. */

export type MetricUnit = "kobo" | "count" | "minutes" | "percent";
export type Basis = "payment_date" | "created_date" | "confirmed_date" | "scheduled_date" | "as_of_now";
export type Tile = { key: string; label: string; description: string; unit: MetricUnit; basis: Basis; value: string | null; visible: boolean };
export type Period = { key: PeriodKey; label: string; from: Date; to: Date };
export type PeriodKey = "7d" | "30d" | "month" | "last-month" | "90d" | "year";
export type Report = {
  period: Period; unitId: string | null; units: { id: string; name: string }[]; tiles: Tile[];
  byUnit: { key: string; label: string; unit: MetricUnit; rows: { name: string; value: string }[] }[];
  trend: { months: string[]; series: { key: string; label: string; kind: "naira" | "count"; values: string[] }[] };
};

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "7d", label: "7 days" }, { key: "30d", label: "30 days" }, { key: "month", label: "This month" },
  { key: "last-month", label: "Last month" }, { key: "90d", label: "90 days" }, { key: "year", label: "12 months" },
];

const LAGOS_MS = 3_600_000; // UTC+1 all year
/** Lagos midnight boundaries, so "this month" means the month on Thelma's calendar. */
export function periodFor(key: string | undefined, now = new Date()): Period {
  const k = (PERIODS.find((p) => p.key === key)?.key ?? "30d") as PeriodKey;
  const local = new Date(now.getTime() + LAGOS_MS);
  const midnight = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - LAGOS_MS);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const tomorrow = midnight(y, m, d + 1);
  const range: Record<PeriodKey, [Date, Date]> = {
    "7d": [midnight(y, m, d - 6), tomorrow],
    "30d": [midnight(y, m, d - 29), tomorrow],
    month: [midnight(y, m, 1), tomorrow],
    "last-month": [midnight(y, m - 1, 1), midnight(y, m, 1)],
    "90d": [midnight(y, m, d - 89), tomorrow],
    year: [midnight(y, m - 11, 1), tomorrow],
  };
  return { key: k, label: PERIODS.find((p) => p.key === k)!.label, from: range[k][0], to: range[k][1] };
}

const BY_UNIT = ["net_collections", "confirmed_bookings"];
const TREND: { key: string; label: string; kind: "naira" | "count" }[] = [
  { key: "net_collections", label: "Net collections", kind: "naira" },
  { key: "confirmed_bookings", label: "Confirmed bookings", kind: "count" },
];

export async function getReport(actor: UserActor, opts: { period?: string; unit?: string }): Promise<Report> {
  const period = periodFor(opts.period);
  return withTx(actor, async (tx) => {
    const units = (await tx.query<{ id: string; name: string }>(
      `select b.id, b.name from core.business_units b where b.status = 'active'
       and exists (select 1 from rpt.metric_definitions d where b.id in (select core.auth_units_with(d.permission_key))) order by b.name`)).rows;
    const unitId = units.some((u) => u.id === opts.unit) ? opts.unit! : null;
    const defs = (await tx.query<{ key: string; label: string; description: string; unit: MetricUnit; basis: Basis; visible: boolean }>(
      `select key, label, description, unit, basis,
         exists (select 1 from core.auth_units_with(permission_key) u where $1::uuid is null or u = $1) as visible
       from rpt.metric_definitions order by position`, [unitId])).rows;
    const tiles: Tile[] = [];
    for (const d of defs) {
      const v = (await tx.query<{ v: string | null }>("select rpt.fn_metric($1, $2, $3, $4)::text as v", [d.key, period.from, period.to, unitId])).rows[0]!.v;
      tiles.push({ ...d, value: v });
    }
    const byUnit: Report["byUnit"] = [];
    for (const key of BY_UNIT) {
      const def = defs.find((d) => d.key === key)!;
      if (!tiles.find((t) => t.key === key)?.visible) continue;
      const rows = (await tx.query<{ unit_name: string; value: string | null }>("select unit_name, value::text from rpt.fn_metric_by_unit($1, $2, $3)", [key, period.from, period.to])).rows;
      byUnit.push({ key, label: def.label, unit: def.unit, rows: rows.filter((r) => r.value !== null).map((r) => ({ name: r.unit_name, value: r.value! })) });
    }
    const series: Report["trend"]["series"] = [];
    let months: string[] = [];
    for (const s of TREND) {
      if (!tiles.find((t) => t.key === s.key)?.visible) continue;
      const rows = (await tx.query<{ month: Date; value: string | null }>("select month, value::text from rpt.fn_metric_monthly($1, 12, $2)", [s.key, unitId])).rows;
      months = rows.map((r) => new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(r.month)));
      series.push({ ...s, values: rows.map((r) => r.value ?? "0") });
    }
    return { period, unitId, units, tiles, byUnit, trend: { months, series } };
  });
}

export function formatMetric(unit: MetricUnit, v: string | null): string {
  if (v === null) return "No data yet";
  if (unit === "kobo") return formatNaira(BigInt(v.split(".")[0]!));
  if (unit === "percent") return `${Number(v).toLocaleString("en-NG", { maximumFractionDigits: 1 })}%`;
  if (unit === "minutes") {
    const n = Math.round(Number(v));
    return n < 60 ? `${n} min` : n < 1440 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}` : `${+(n / 1440).toFixed(1)} days`;
  }
  return Number(v).toLocaleString("en-NG");
}
