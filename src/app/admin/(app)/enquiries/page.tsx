import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/staff";
import Link from "next/link";
import { EnquiryFilters } from "@/components/admin/enquiries/enquiry-filters";
import { SignedOut } from "@/components/admin/enquiries/signed-out";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/time";
import { getEnquiryRepo } from "@/domain/crm/enquiries";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUS_TONE, ENQUIRY_STATUSES, isEnquiryStatus, slaLabel } from "@/domain/crm/enquiry-status";
import { humanise, type EnquiryFilters as Filters, type EnquiryView } from "@/domain/crm/enquiry-types";

export const metadata: Metadata = { title: "Enquiries" };
export const dynamic = "force-dynamic";

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const VIEWS: { view: EnquiryView; label: string }[] = [
  { view: "open", label: "Open" },
  ...ENQUIRY_STATUSES.map((s) => ({ view: s as EnquiryView, label: ENQUIRY_STATUS_LABEL[s] })),
  { view: "all", label: "All" },
];

function received(d: Date, now: Date) {
  return formatDate(d) === formatDate(now) ? `Today, ${formatTime(d)}` : formatDate(d);
}

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireStaff();
  const sp = await searchParams;
  const rawView = one(sp.view);
  const filters: Filters = {
    view: rawView === "all" || isEnquiryStatus(rawView) ? rawView : "open",
    unit: one(sp.unit) || undefined,
    overdue: one(sp.overdue) === "1",
    mine: one(sp.mine) === "1",
    q: one(sp.q).slice(0, 80) || undefined,
    cursor: one(sp.cursor) || undefined,
  };

  const repo = await getEnquiryRepo();
  if (repo.mode === "signed_out") return <SignedOut />;
  const [units, page] = await Promise.all([repo.units(), repo.list(filters)]);
  const now = new Date();

  const href = (over: Partial<Record<"view" | "unit" | "overdue" | "mine" | "q" | "cursor", string | undefined>>) => {
    const p = new URLSearchParams();
    const merged = { view: filters.view, unit: filters.unit, overdue: filters.overdue ? "1" : undefined, mine: filters.mine ? "1" : undefined, q: filters.q, ...over };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "view" && v === "open")) p.set(k, v);
    const s = p.toString();
    return `/admin/enquiries${s ? `?${s}` : ""}`;
  };
  const filtered = Boolean(filters.unit || filters.overdue || filters.mine || filters.q);

  return (
    <div className="w-full pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Enquiries</h1>
          <p className="mt-1 text-small text-grey-700">
            <span className="tabular">{page.counts.open}</span> open
            {page.counts.overdue > 0 && (
              <>
                {", "}
                <Link href={href({ view: "open", overdue: "1", cursor: undefined })} className="font-semibold text-danger-700 underline-offset-4 hover:underline">
                  <span className="tabular">{page.counts.overdue}</span> overdue
                </Link>
              </>
            )}
          </p>
        </div>
        {repo.mode === "demo" && <DemoLabel />}
      </header>

      <div className="mt-6 rounded-panel bg-white shadow-panel p-4 md:p-5">
      <nav aria-label="Enquiry status" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ul className="flex min-w-max gap-1 rounded-pill bg-grey-100 p-1 md:inline-flex">
          {VIEWS.map(({ view, label }) => {
            const active = filters.view === view;
            const n = view === "open" ? page.counts.open : view === "all" ? page.counts.all : page.counts[view];
            return (
              <li key={view}>
                <Link
                  href={href({ view, cursor: undefined })}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center gap-2 rounded-pill px-3.5 text-small font-semibold transition-colors duration-[200ms]",
                    active ? "bg-grey-950 text-white" : "text-grey-700 hover:bg-white hover:text-grey-950",
                  )}
                >
                  {label}
                  <span className={cn("tabular rounded-pill px-1.5 text-micro", active ? "bg-pink-300 text-burgundy-900" : "bg-white")}>{n}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-4">
        <EnquiryFilters view={filters.view} q={filters.q ?? ""} unit={filters.unit ?? ""} overdue={Boolean(filters.overdue)} mine={Boolean(filters.mine)} units={units} />
      </div>
      </div>

      {page.items.length === 0 ? (
        <div className="mt-5 rounded-panel bg-white shadow-panel px-6 py-12 text-center">
          <p className="font-semibold">
            {filters.overdue && !filters.q ? "Nothing overdue. Every enquiry has had a reply in time." : filtered ? "No enquiries match these filters." : `No ${filters.view === "all" ? "" : `${filters.view === "open" ? "open" : ENQUIRY_STATUS_LABEL[filters.view].toLowerCase()} `}enquiries.`}
          </p>
          <p className="mt-2 text-small text-grey-700">
            {filtered ? "Try another business or clear the filters." : "New requests from the website, WhatsApp and phone land here."}
          </p>
          {filtered && (
            <Link href={href({ unit: undefined, overdue: undefined, mine: undefined, q: undefined, cursor: undefined })} className="mt-5 inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">
              Clear filters
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 lg:rounded-panel lg:bg-white lg:px-2 lg:pt-3 lg:pb-2 lg:shadow-panel">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_8rem_minmax(0,1.3fr)_minmax(0,1.3fr)_7rem] gap-4 border-b border-grey-200 px-4 pb-2 text-micro font-semibold tracking-[0.04em] text-grey-500 uppercase lg:grid" aria-hidden="true">
            <span>Enquiry</span>
            <span>Business</span>
            <span>Status</span>
            <span>Reply by</span>
            <span>Owner</span>
            <span className="text-right">Received</span>
          </div>
          <ul className="mt-3 flex flex-col gap-2 lg:mt-0 lg:gap-0 lg:divide-y lg:divide-grey-200" aria-label="Enquiries">
            {page.items.map((e) => {
              const sla = slaLabel(e, now);
              return (
                <li key={e.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 rounded-panel bg-white shadow-panel p-4 transition-colors duration-[200ms] hover:bg-pink-50 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_8rem_minmax(0,1.3fr)_minmax(0,1.3fr)_7rem] lg:items-center lg:rounded-none lg:bg-transparent lg:shadow-none lg:py-3.5">
                  <div className="min-w-0">
                    <Link href={`/admin/enquiries/${e.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-burgundy-700">
                      {e.customerName}
                    </Link>
                    <span className="tabular text-micro text-grey-500">{e.reference}</span>
                  </div>
                  <div className="col-start-1 min-w-0 text-small text-grey-700 lg:col-start-auto">
                    <span className="font-medium text-grey-950">{e.unitName}</span>
                    <span className="text-grey-500"> · {humanise(e.serviceKey)}</span>
                  </div>
                  <div className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
                    <StatusBadge status={ENQUIRY_STATUS_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</StatusBadge>
                  </div>
                  <div className="text-small">
                    {sla ? (
                      <span className={cn("inline-flex items-center gap-1.5", sla.tone === "danger" ? "font-semibold text-danger-700" : sla.tone === "warning" ? "font-semibold text-warning-700" : "text-grey-700")}>
                        {sla.tone !== "neutral" && <span aria-hidden="true" className={cn("size-1.5 rounded-full", sla.tone === "danger" ? "bg-danger-700" : "bg-warning-700")} />}
                        {sla.text}
                      </span>
                    ) : (
                      <span className="text-grey-500">Closed</span>
                    )}
                  </div>
                  <div className="col-start-1 text-small lg:col-start-auto">
                    {e.ownerName ? <span className="text-grey-700">{e.ownerName}</span> : <span className="text-grey-500">Unassigned</span>}
                  </div>
                  <div className="col-start-2 justify-self-end text-micro text-grey-500 lg:col-start-auto lg:text-right lg:text-small">{received(e.createdAt, now)}</div>
                </li>
              );
            })}
          </ul>
          </div>
          {page.nextCursor && (
            <div className="mt-6 text-center">
              <Link href={href({ cursor: page.nextCursor })} className="inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">
                Show more enquiries
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
