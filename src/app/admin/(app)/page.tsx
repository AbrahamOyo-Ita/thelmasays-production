import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getToday } from "@/domain/rpt/today";
import { decideNeedsYou } from "./actions";
import { DeviceSetup } from "@/components/admin/device-setup";
import { NeedsYou } from "@/components/admin/needs-you";
import { AdminIcon, type IconName } from "@/components/admin/icons";
import { Delta, IconChip, Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { TrendChart } from "@/components/admin/dashboard/trend-chart";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";
import { formatDate, TZ } from "@/lib/time";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

function greeting(now: Date) {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(now),
  );
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const UNIT_ICON: Record<string, IconName> = {
  "crystal-clean": "broom",
  coaching: "compass",
  speaking: "mic",
  compere: "sparkle",
  productions: "content",
};

const pill =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-5 text-small font-semibold transition-[transform,background-color] duration-[200ms] active:scale-[0.98]";

export default async function TodayPage() {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null; // the layout explains what is not connected
  const now = new Date();
  const firstName = session.mode === "live" ? session.name.split(/\s+/)[0] : "Thelma";
  const data = await getToday(session);
  const demo = data.mode === "demo";
  const c = data.collections;
  // Demo shows January to December; live shows the last 12 months ending now.
  const highlight = demo
    ? Number(new Intl.DateTimeFormat("en-GB", { month: "numeric", timeZone: TZ }).format(now)) - 1
    : data.trend.months.length - 1;

  return (
    <div className="pt-3 md:pt-5">
      {/* Greeting + search */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[2rem] leading-[1.05] tracking-[-0.025em] md:text-[2.5rem]">
            {greeting(now)}, <em className="serif-em text-burgundy-700">{firstName}</em>
          </h1>
          <p className="mt-2 text-small text-grey-500">
            {formatDate(now)} · Stay on top of requests, payments and today&apos;s work.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <form action="/admin/enquiries" role="search" className="relative flex-1 md:w-72 md:flex-none">
            <label htmlFor="home-search" className="sr-only">
              Search enquiries
            </label>
            <AdminIcon
              name="search"
              size={18}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-grey-500"
            />
            <input
              id="home-search"
              name="q"
              type="search"
              placeholder="Search enquiries"
              className="min-h-11 w-full rounded-pill bg-white pr-4 pl-11 text-small shadow-panel placeholder:text-grey-500"
            />
          </form>
          {demo && <DemoLabel className="shrink-0" />}
        </div>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        {/* Main column */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className={cn("grid gap-5", c && "md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]")}>
            {/* Collections: the wallet moment. Hidden, never zeroed, for staff without finance access. */}
            {c && (
              <Panel aria-labelledby="collect-title">
                <PanelTitle
                  id="collect-title"
                  sub="Verified today, by payment date"
                  action={
                    <Link
                      href="/admin/finance"
                      className={cn(
                        pill,
                        "min-h-9 bg-pink-300 px-3.5 text-micro text-burgundy-900 hover:bg-pink-100",
                      )}
                    >
                      Finance <AdminIcon name="arrowUpRight" size={14} />
                    </Link>
                  }
                >
                  Collections
                </PanelTitle>
                <p className="tabular mt-5 flex items-baseline gap-2 text-[2.5rem] leading-none font-semibold tracking-[-0.03em]">
                  {formatNaira(BigInt(c.todayKobo))}
                  <span className="text-small font-semibold tracking-normal text-grey-500">NGN</span>
                </p>
                <p className="mt-2 flex items-center gap-2 text-micro text-grey-500">
                  {c.deltaPct === null ? (
                    "Nothing to compare with last week yet"
                  ) : (
                    <>
                      <Delta pct={c.deltaPct} /> on the same day last week
                    </>
                  )}
                </p>
                <ul className="mt-5 grid grid-cols-3 gap-2.5">
                  {data.units.slice(0, 3).map((u) => (
                    <li key={u.slug}>
                      <Link
                        href={`/admin/enquiries?unit=${u.slug}`}
                        className="flex min-h-[5.25rem] flex-col items-center justify-center gap-2 rounded-tile border border-grey-200 px-2 text-center text-micro font-semibold text-grey-700 transition-colors duration-[200ms] hover:border-pink-300 hover:bg-pink-50"
                      >
                        <AdminIcon name={UNIT_ICON[u.slug] ?? "home"} size={20} className="text-pink-500" />
                        {u.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            {/* KPI cards */}
            <ul className={cn("grid grid-cols-2 gap-5", !c && "lg:grid-cols-4")} aria-label="Key numbers">
              {data.kpis.map((k) => (
                <li key={k.key}>
                  <Link
                    href={k.href}
                    className="group flex h-full min-h-[8.5rem] flex-col justify-between rounded-panel bg-white p-4 shadow-panel transition-transform duration-[200ms] hover:-translate-y-0.5 md:p-5"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <IconChip icon={k.icon} tone={k.tone} />
                      <AdminIcon
                        name="arrowUpRight"
                        size={16}
                        className="text-grey-300 transition-colors group-hover:text-grey-950"
                      />
                    </span>
                    <span className="mt-3 text-small font-semibold text-grey-700">{k.label}</span>
                    <span className="mt-2 flex flex-wrap items-end gap-x-2 gap-y-1">
                      <span className="tabular text-[1.375rem] leading-none font-semibold tracking-[-0.02em] md:text-[1.5rem]">
                        {k.money ? formatNaira(BigInt(k.value)) : k.value}
                      </span>
                      {k.deltaPct !== null && <Delta pct={k.deltaPct} goodWhenDown={k.goodWhenDown} />}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <Panel aria-label="Performance chart">
            <TrendChart months={data.trend.months} initialIndex={highlight} series={data.trend.series} />
          </Panel>

          <Panel aria-labelledby="needs-title">
            <PanelTitle
              id="needs-title"
              sub="Approvals, conflicts and payment exceptions"
              action={
                <span className="tabular rounded-pill bg-pink-100 px-2.5 py-1 text-micro font-bold text-burgundy-700">
                  {data.needsYou.length}
                </span>
              }
            >
              Needs you
            </PanelTitle>
            <p className="mt-1 text-micro text-grey-500 lg:hidden">Swipe right to approve.</p>
            <div className="mt-4">
              <NeedsYou items={data.needsYou} decide={demo ? undefined : decideNeedsYou} />
            </div>
          </Panel>
        </div>

        {/* Side column */}
        <div className="flex min-w-0 flex-col gap-5">
          <Panel aria-labelledby="units-title">
            <PanelTitle id="units-title" sub="Open a business's enquiries">
              Your businesses
            </PanelTitle>
            <ul className="mt-4 flex items-center gap-2.5">
              {data.units.map((u, i) => (
                <li key={u.slug}>
                  <Link
                    href={`/admin/enquiries?unit=${u.slug}`}
                    title={u.name}
                    className={cn(
                      "grid size-11 place-items-center rounded-full text-micro font-bold ring-2 ring-white transition-transform duration-[200ms] hover:-translate-y-0.5",
                      i === 0
                        ? "bg-pink-300 text-burgundy-900 outline-2 outline-offset-2 outline-pink-300"
                        : i % 2
                          ? "bg-pink-100 text-burgundy-700"
                          : "bg-grey-100 text-grey-700",
                    )}
                  >
                    <span aria-hidden="true">{u.short}</span>
                    <span className="sr-only">{u.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          {/* The dark card (finance access only) */}
          {c && (
            <Panel aria-labelledby="week-title" className="p-3 md:p-3">
              <Link
                href="/admin/finance"
                className="on-dark relative block overflow-hidden rounded-card bg-burgundy-900 p-5 text-white transition-transform duration-[200ms] active:scale-[0.99]"
              >
                <span
                  aria-hidden="true"
                  className="absolute -top-16 -right-10 size-48 rounded-full bg-pink-500/35 blur-3xl"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-20 -left-10 size-44 rounded-full bg-burgundy-500/60 blur-3xl"
                />
                <span className="relative flex items-center justify-between">
                  <AdminIcon name="wallet" size={22} className="text-pink-300" />
                  <span className="text-micro font-semibold tracking-[0.08em] text-pink-100 uppercase">
                    ThelmaSays
                  </span>
                </span>
                <span id="week-title" className="relative mt-6 block text-micro text-pink-100">
                  Verified since Monday
                </span>
                <span className="tabular relative mt-1 block text-[1.75rem] leading-none font-semibold tracking-[-0.02em]">
                  {formatNaira(BigInt(c.weekKobo))}
                </span>
                <span className="relative mt-5 flex items-end justify-between text-micro">
                  <span>
                    <span className="block text-pink-100">Outstanding</span>
                    <span className="tabular mt-0.5 block text-small font-semibold">
                      {formatNaira(BigInt(c.outstandingKobo))}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-pink-100">As of</span>
                    <span className="mt-0.5 block text-small font-semibold">{formatDate(now)}</span>
                  </span>
                </span>
              </Link>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link
                  href="/admin/finance"
                  className={cn(pill, "bg-pink-300 text-burgundy-900 hover:bg-pink-100")}
                >
                  Payments
                </Link>
                <Link
                  href="/admin/finance"
                  className={cn(pill, "bg-grey-100 text-grey-950 hover:bg-grey-200")}
                >
                  Invoices
                </Link>
              </div>
            </Panel>
          )}

          <Panel aria-labelledby="quick-title">
            <PanelTitle id="quick-title">Quick actions</PanelTitle>
            <ul className="mt-4 grid grid-cols-3 gap-2.5">
              {(
                [
                  { label: "Enquiries", href: "/admin/enquiries", icon: "enquiries" },
                  { label: "Invite staff", href: "/admin/settings/staff", icon: "userPlus" },
                  { label: "More", href: "/admin/more", icon: "more" },
                ] as const
              ).map((a) => (
                <li key={a.href}>
                  <Link
                    href={a.href}
                    className="flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-tile border border-grey-200 text-micro font-semibold text-grey-700 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-grey-950"
                  >
                    <AdminIcon name={a.icon} size={20} />
                    {a.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel aria-labelledby="next-title">
            <PanelTitle
              id="next-title"
              sub={demo ? "Today, Africa/Lagos" : "Enquiries due a first reply, soonest first"}
            >
              {data.nextUpTitle}
            </PanelTitle>
            {data.nextUp.length === 0 && (
              <p className="mt-3 text-small text-grey-500">
                Nothing waiting. New requests appear here with their reply-by time.
              </p>
            )}
            <ul className="mt-3 space-y-1">
              {data.nextUp.map((n) => (
                <li key={n.id} className="relative flex min-h-14 items-center gap-3 rounded-tile px-1 py-2">
                  <span className="tabular shrink-0 rounded-pill bg-pink-50 px-2.5 py-1 text-micro font-bold text-burgundy-700">
                    {n.time}
                  </span>
                  <span className="min-w-0">
                    {n.href ? (
                      <Link
                        href={n.href}
                        className="block truncate text-small font-semibold after:absolute after:inset-0 hover:text-burgundy-700"
                      >
                        {n.title}
                      </Link>
                    ) : (
                      <span className="block truncate text-small font-semibold">{n.title}</span>
                    )}
                    <span className="block truncate text-micro text-grey-500">{n.meta}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <DeviceSetup />

          <Panel aria-labelledby="activity-title">
            <PanelTitle id="activity-title">Activity</PanelTitle>
            {data.activity.length === 0 && (
              <p className="mt-3 text-small text-grey-500">
                No activity yet. Requests, status changes and payments will show here.
              </p>
            )}
            <ol className="mt-3">
              {data.activity.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start gap-3 border-b border-grey-100 py-3 last:border-b-0"
                >
                  <span className="tabular w-16 shrink-0 pt-0.5 text-micro text-grey-500">{a.at}</span>
                  <span className="min-w-0 flex-1 text-small">
                    <span className="block">{a.text}</span>
                    <span className="mt-1 inline-flex">
                      <StatusBadge status={a.tone}>{a.unit}</StatusBadge>
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
