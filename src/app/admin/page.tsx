import Image from "next/image";
import Link from "next/link";
import { demoActivity, demoCollections, demoNeedsYou, demoNextUp } from "@/content/admin-demo";
import { CollectionsCard } from "@/components/admin/collections-card";
import { DeviceSetup } from "@/components/admin/device-setup";
import { NeedsYou } from "@/components/admin/needs-you";
import { DemoLabel, type Status } from "@/components/ui/labels";
import { Select } from "@/components/ui/select";
import { TZ } from "@/lib/time";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const toneDot: Record<Status, string> = {
  success: "bg-success-700",
  warning: "bg-warning-700",
  danger: "bg-danger-700",
  info: "bg-info-700",
  neutral: "bg-grey-300",
};

const units = [
  { value: "all", label: "All businesses" },
  { value: "crystal-clean", label: "Crystal Clean" },
  { value: "coaching", label: "Coaching" },
  { value: "speaking", label: "Speaking" },
  { value: "compere", label: "Compere" },
  { value: "productions", label: "Productions" },
];

export default function TodayPage() {
  const now = new Date();
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(now);
  const c = demoCollections;
  const needs = demoNeedsYou.length;
  return (
    <div className="mx-auto w-full max-w-[76rem] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-12 md:px-8 md:pt-10 lg:px-10">
      {/* Greeting: the one memorable moment. Her portrait in the arch from the public site. */}
      <header className="relative">
        <div aria-hidden="true" className="greeting-glow pointer-events-none absolute -top-24 -left-24 h-72 w-[36rem] max-w-[120vw]" />
        <div className="relative flex flex-wrap items-end gap-x-5 gap-y-5 md:flex-nowrap md:gap-x-8">
          <div className="arch-reveal relative h-[7.25rem] w-[5.75rem] shrink-0 overflow-hidden rounded-t-full rounded-b-[14px] bg-burgundy-700 shadow-[var(--shadow-glow)] md:h-[10.5rem] md:w-[8.25rem]">
            <Image src="/images/thelma/hero.jpg" alt="Thelma Benson" fill priority sizes="132px" className="object-cover" style={{ objectPosition: "50% 20%" }} />
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <p className="rise-in text-small text-grey-500" style={{ ["--i" as string]: 0 }}>
              {day}
            </p>
            <h1 className="rise-in mt-1.5 font-display text-[2.125rem] leading-[1.02] tracking-[-0.025em] text-grey-950 md:text-[3.5rem]" style={{ ["--i" as string]: 1 }}>
              {greeting(now)}, Thelma
            </h1>
            <p className="rise-in mt-3 max-w-[36rem] text-grey-700 md:text-[1.0625rem]" style={{ ["--i" as string]: 2 }}>
              {needs} {needs === 1 ? "thing needs" : "things need"} you, and {demoNextUp.length} bookings are on today.
            </p>
          </div>
          <div className="flex shrink-0 basis-full items-center justify-between gap-3 md:basis-auto md:flex-col md:items-end md:pb-1">
            <Select variant="pill" aria-label="Show one business" defaultValue="all" options={units} />
            <DemoLabel />
          </div>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 md:mt-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-10">
        <div className="flex flex-col gap-8">
          <CollectionsCard
            todayKobo={c.todayKobo.toString()}
            weekKobo={c.weekKobo.toString()}
            outstandingKobo={c.outstandingKobo.toString()}
            deltaPct={c.deltaPct}
            days={c.days.map((d) => ({ label: d.label, kobo: d.kobo.toString() }))}
          />

          <section aria-labelledby="needs-title">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 id="needs-title" className="font-display text-[1.5rem] leading-tight">
                Needs you <span className="tabular ml-1.5 align-middle font-sans text-small font-semibold text-burgundy-700">{needs}</span>
              </h2>
              <span className="text-micro text-grey-500 lg:hidden">Swipe right to approve</span>
            </div>
            <NeedsYou items={demoNeedsYou.map((i) => ({ ...i, amountKobo: i.amountKobo?.toString() }))} />
          </section>
        </div>

        <div className="flex flex-col gap-8">
          <section aria-labelledby="today-title" className="surface p-5 md:p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="today-title" className="font-display text-[1.5rem] leading-tight">
                On today
              </h2>
              <Link href="/admin/calendar" className="text-small font-semibold text-burgundy-700 hover:underline">
                Calendar
              </Link>
            </div>
            <ol className="relative mt-5">
              <span aria-hidden="true" className="absolute top-2 bottom-2 left-[5.25rem] w-px bg-grey-200" />
              {demoNextUp.map((n, i) => {
                const [where, ref] = n.meta.split(" · ");
                return (
                  <li key={n.meta} className="relative grid grid-cols-[4.5rem_1.5rem_minmax(0,1fr)] items-start gap-x-1.5 py-3">
                    <span className="tabular pt-0.5 text-small font-semibold text-burgundy-700">{n.time}</span>
                    <span aria-hidden="true" className="relative flex justify-center pt-1.5">
                      <span className={cn("size-2.5 rounded-full ring-4 ring-white", i === 0 ? "bg-burgundy-700" : "bg-pink-300")} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{n.title}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-small text-grey-500">
                        <span>{n.unit}</span>
                        <span className="truncate">{where}</span>
                        {ref && <span className="tabular">{ref}</span>}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="activity-title">
            <h2 id="activity-title" className="font-display text-[1.5rem] leading-tight">
              Latest
            </h2>
            <ol className="mt-3">
              {demoActivity.slice(0, 6).map((a, i) => (
                <li key={i} className="flex items-start gap-3 py-2.5">
                  <span aria-hidden="true" className={cn("mt-[0.5rem] size-1.5 shrink-0 rounded-full", toneDot[a.tone])} />
                  <span className="min-w-0 flex-1 text-small text-grey-950">
                    {a.text}
                    <span className="mt-0.5 block text-micro text-grey-500">
                      {a.unit}, {a.at}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <DeviceSetup />
        </div>
      </div>
    </div>
  );
}
