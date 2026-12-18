import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { demoActivity, demoCollections, demoNeedsYou, demoNextUp } from "@/content/admin-demo";
import { DeviceSetup } from "@/components/admin/device-setup";
import { NeedsYou } from "@/components/admin/needs-you";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";
import { formatDate, TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function TodayPage() {
  await requireStaff();
  const now = new Date();
  const c = demoCollections;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8">
      {/* Header */}
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-small text-grey-500">{formatDate(now)}</p>
          <h1 className="mt-1 font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">
            {greeting(now)}, <em className="serif-em">Thelma</em>
          </h1>
        </div>
        <label className="relative mt-2">
          <span className="sr-only">Filter by business</span>
          <select className="min-h-11 appearance-none rounded-pill bg-grey-100 py-2 pr-9 pl-4 text-small font-semibold text-grey-950" defaultValue="all">
            <option value="all">All units</option>
            <option>Crystal Clean</option>
            <option>Coaching</option>
            <option>Speaking</option>
            <option>Compere</option>
            <option>Productions</option>
          </select>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </label>
      </header>

      <div className="mt-3">
        <DemoLabel />
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-8">
        <div className="flex flex-col gap-6">
          {/* Collections: the banking-app moment */}
          <Link href="/admin/finance" className="on-dark group block overflow-hidden rounded-card bg-burgundy-900 p-6 text-white transition-[transform] duration-[200ms] active:scale-[0.99]">
            <div className="flex items-center justify-between">
              <p className="text-small text-pink-100">Verified today</p>
              <span className="text-micro text-pink-100 group-hover:text-white">Open Finance →</span>
            </div>
            <p className="tabular mt-2 text-[2.75rem] leading-none font-semibold tracking-[-0.02em]">{formatNaira(c.todayKobo)}</p>
            <p className="mt-2 text-small text-pink-100">
              <span className="text-pink-300">+{c.deltaPct}%</span> on the same day last week · by payment date
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/15 pt-4">
              <div>
                <dt className="text-micro text-pink-100">This week</dt>
                <dd className="tabular mt-1 text-lg font-semibold">{formatNaira(c.weekKobo)}</dd>
              </div>
              <div>
                <dt className="text-micro text-pink-100">Outstanding receivables</dt>
                <dd className="tabular mt-1 text-lg font-semibold">{formatNaira(c.outstandingKobo)}</dd>
              </div>
            </dl>
          </Link>

          <section aria-labelledby="needs-title">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="needs-title" className="font-sans text-base font-semibold">
                Needs you <span className="tabular ml-1 rounded-pill bg-pink-100 px-2 py-0.5 text-micro text-burgundy-700">{demoNeedsYou.length}</span>
              </h2>
              <span className="text-micro text-grey-500 lg:hidden">Swipe right to approve</span>
            </div>
            <NeedsYou items={demoNeedsYou.map((i) => ({ ...i, amountKobo: i.amountKobo?.toString() }))} />
          </section>

          <section aria-labelledby="next-title">
            <h2 id="next-title" className="mb-3 font-sans text-base font-semibold">
              Next up
            </h2>
            <ul className="divide-y divide-grey-200 rounded-card border border-grey-200">
              {demoNextUp.map((n) => (
                <li key={n.meta}>
                  <a href="#" className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-porcelain">
                    <span className="tabular w-[4.5rem] shrink-0 text-small font-semibold text-burgundy-700">{n.time}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{n.title}</span>
                      <span className="block truncate text-small text-grey-500">{n.meta}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <DeviceSetup />
          <section aria-labelledby="activity-title">
            <h2 id="activity-title" className="mb-3 font-sans text-base font-semibold">
              Activity
            </h2>
            <ol className="rounded-card border border-grey-200">
              {demoActivity.map((a, i) => (
                <li key={i} className="flex items-start gap-3 border-b border-grey-200 px-4 py-3 last:border-b-0">
                  <span className="tabular w-[4.5rem] shrink-0 pt-0.5 text-micro text-grey-500">{a.at}</span>
                  <span className="min-w-0 flex-1 text-small">
                    <span className="block">{a.text}</span>
                    <span className="mt-1 inline-flex">
                      <StatusBadge status={a.tone}>{a.unit}</StatusBadge>
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
