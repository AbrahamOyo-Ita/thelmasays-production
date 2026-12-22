import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { TrendChart } from "@/components/admin/dashboard/trend-chart";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { formatMetric, getReport, PERIODS, type Basis } from "@/domain/rpt/reports";
import { requireStaff } from "@/lib/auth/staff";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const BASIS: Record<Basis, string> = {
  payment_date: "By payment date", created_date: "By date created", confirmed_date: "By date confirmed", scheduled_date: "By event date", as_of_now: "As of now",
};

/** R3 reports (D-044): the launch tiles from PRD section 22, each with its period and date basis. */
export default async function Reports({ searchParams }: { searchParams: Promise<{ period?: string; unit?: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Reports</h1>
        <p className="mt-2 text-small text-grey-500">Reports appear here once the database is connected. Every figure comes from real records.</p>
      </div>
    );
  }
  const sp = await searchParams;
  const r = await getReport(session.actor, sp);
  const shown = r.tiles.filter((t) => t.visible);
  const range = `${formatDate(r.period.from)} to ${formatDate(new Date(r.period.to.getTime() - 1))}`;
  const unitName = r.units.find((u) => u.id === r.unitId)?.name ?? "All businesses";
  const qs = (p: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const period = p.period ?? r.period.key;
    if (period !== "30d") q.set("period", period);
    const unit = "unit" in p ? p.unit : r.unitId;
    if (unit) q.set("unit", unit);
    const s = q.toString();
    return s ? `/admin/reports?${s}` : "/admin/reports";
  };

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Reports</h1>
          <p className="mt-1 text-small text-grey-500">{unitName} · {range}. Each figure states the date it counts by.</p>
        </div>
        {r.units.length > 1 && (
          <form method="get" action="/admin/reports" className="flex items-end gap-2">
            {r.period.key !== "30d" && <input type="hidden" name="period" value={r.period.key} />}
            <label htmlFor="unit" className="sr-only">Business</label>
            <Select id="unit" name="unit" defaultValue={r.unitId ?? ""} className="min-w-52">
              <option value="">All businesses</option>
              {r.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
            <Button type="submit" variant="secondary">Show</Button>
          </form>
        )}
      </header>

      <nav aria-label="Period" className="mt-5 flex flex-wrap gap-1.5">
        {PERIODS.map((p) => {
          const on = p.key === r.period.key;
          return (
            <Link key={p.key} href={qs({ period: p.key })} aria-current={on ? "page" : undefined}
              className={cn("inline-flex min-h-10 items-center rounded-pill px-3.5 text-small font-semibold", on ? "bg-grey-950 text-white" : "bg-white text-grey-700 hover:bg-grey-200")}>
              {p.label}
            </Link>
          );
        })}
      </nav>

      {shown.length === 0 && <p className="mt-6 rounded-panel bg-white p-6 text-small text-grey-500">You have no reports for this business. Ask the owner if you need one.</p>}
      <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((t) => (
          <li key={t.key} className="flex flex-col rounded-panel bg-white p-5 shadow-panel">
            <p className="text-small font-semibold text-grey-700">{t.label}</p>
            <p className={cn("tabular mt-3 font-display leading-none", t.value === null ? "text-[1.25rem] text-grey-500" : "text-[2.25rem]")}>{formatMetric(t.unit, t.value)}</p>
            <p className="mt-3 text-micro text-grey-500">{t.description}</p>
            <p className="mt-auto pt-3 text-micro font-semibold text-burgundy-700">{BASIS[t.basis]}{t.basis === "as_of_now" ? "" : `, ${r.period.label.toLowerCase()}`}</p>
          </li>
        ))}
      </ul>

      {r.trend.series.length > 0 && (
        <Panel aria-labelledby="trend-title" className="mt-5">
          <PanelTitle id="trend-title" sub={`Last 12 months, ${unitName.toLowerCase() === "all businesses" ? "all businesses" : unitName}. Collections by payment date, bookings by date confirmed.`}>Trend</PanelTitle>
          <div className="mt-4"><TrendChart months={r.trend.months} series={r.trend.series} initialIndex={r.trend.months.length - 1} /></div>
        </Panel>
      )}

      {r.byUnit.length > 0 && !r.unitId && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {r.byUnit.map((b) => {
            const max = Math.max(1, ...b.rows.map((x) => Math.abs(Number(x.value))));
            return (
              <Panel key={b.key} aria-labelledby={`by-${b.key}`}>
                <PanelTitle id={`by-${b.key}`} sub={`By business, ${r.period.label.toLowerCase()}.`}>{b.label}</PanelTitle>
                {b.rows.length === 0 ? <p className="mt-4 text-small text-grey-500">Nothing in this period.</p> : (
                  <ul className="mt-4 flex flex-col gap-3">
                    {b.rows.map((x) => (
                      <li key={x.name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-small">
                        <span className="truncate">{x.name}</span>
                        <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-pill bg-grey-100">
                          <span className="block h-full rounded-pill bg-burgundy-700" style={{ width: `${Math.round((Math.abs(Number(x.value)) / max) * 100)}%` }} />
                        </span>
                        <span className="tabular font-semibold">{formatMetric(b.unit, x.value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
