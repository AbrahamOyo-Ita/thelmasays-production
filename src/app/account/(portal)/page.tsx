import type { Metadata } from "next";
import Link from "next/link";
import { payInvoiceAction, resendMyTicketsAction, withdrawApplicationAction, withdrawJobApplicationAction } from "./actions";
import { APPLICATION_STATUS, ENQUIRY_STATUS, ENQUIRY_STEPS, PAYMENT_STATUS, REGISTRATION_STATUS, serviceLabel } from "@/components/account/labels";
import { one, type Search } from "@/components/account/heading";
import { AdminIcon, type IconName } from "@/components/admin/icons";
import { Button, ButtonLink } from "@/components/ui/button";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { demoPortal } from "@/content/demo-account";
import { listMyOrders, type MyOrder } from "@/domain/evt/tickets";
import { listMyVendorApplications, type MyVendorApplication } from "@/domain/evt/vendors";
import { getMyEmployer, listMyApplications, type MyApplication, type MyEmployer } from "@/domain/rec/recruitment";
import { STAGE_LABEL, VACANCY_STATUS } from "@/domain/rec/labels";
import { claimAndLoadPortal, type Portal, type PortalApplication, type PortalEnquiry, type PortalInvoice, type PortalRegistration } from "@/domain/crm/portal";
import { requireCustomer } from "@/lib/auth/customer";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatDate, formatTime, TZ } from "@/lib/time";

export const metadata: Metadata = { title: "Overview" };

const PANEL = "rounded-panel bg-white p-5 shadow-panel md:p-7";

function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const day = (iso: string) => formatDate(new Date(`${iso}T12:00:00Z`));

export default async function AccountOverview({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const s = await requireCustomer();
  if (s.mode === "unavailable") {
    return (
      <div className={cn(PANEL, "mx-auto max-w-xl text-center")}>
        <h1 className="font-display text-[2rem] leading-tight">Your account is not ready yet</h1>
        <p className="mt-3 text-grey-700">{s.reason} You can still follow a request with the link in your email or WhatsApp message.</p>
      </div>
    );
  }
  const demo = s.mode === "demo";
  const portal: Portal = demo ? demoPortal : await claimAndLoadPortal(s.actor);
  const orders: MyOrder[] = demo ? [] : await listMyOrders(s.actor).catch(() => []);
  const stalls: MyVendorApplication[] = demo ? [] : await listMyVendorApplications(s.actor).catch(() => []);
  const jobs: MyApplication[] = demo ? [] : await listMyApplications(s.actor).catch(() => []);
  const employer: MyEmployer | null = demo ? null : await getMyEmployer(s.actor).catch(() => null);
  const toPay = portal.invoices.filter((i) => BigInt(i.outstandingKobo) > 0n);
  const settled = portal.invoices.filter((i) => BigInt(i.outstandingKobo) <= 0n);
  const owed = toPay.reduce((sum, i) => sum + BigInt(i.outstandingKobo), 0n);
  const open = portal.enquiries.filter((e) => e.status !== "won" && e.status !== "lost");
  const empty = portal.enquiries.length + portal.registrations.length + portal.applications.length + portal.invoices.length + orders.length + stalls.length + jobs.length === 0 && !employer;
  const first = portal.name?.split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <section className="relative overflow-hidden rounded-panel bg-burgundy-900 p-6 text-white md:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-burgundy-700/50 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-pink-100">Your account</p>
            <h1 className="mt-3 font-display text-[2.25rem] leading-[1.05] tracking-[-0.02em] md:text-[3.5rem]">
              {greeting()}{first ? <>, <em className="serif-em text-pink-300">{first}</em></> : null}.
            </h1>
            <p className="mt-3 max-w-xl text-pink-100">
              {empty ? "Nothing here yet. Requests, invoices and training seats you make with this email show up here." : "Here is where everything stands today."}
            </p>
          </div>
          {demo && <DemoLabel tone="dark" />}
        </div>
        <dl className="relative mt-8 grid grid-cols-3 gap-3 md:max-w-2xl">
          <Stat label="To pay" value={formatNaira(owed)} />
          <Stat label="Open requests" value={String(open.length)} />
          <Stat label="Training seats" value={String(portal.registrations.length)} />
        </dl>
      </section>

      {one(q.pay) === "settled" && <Notice tone="success">That invoice is already paid in full. Nothing more to do.</Notice>}
      {one(q.pay) === "missing" && <Notice tone="warning">We could not open that invoice. Refresh this page and try again, or message us.</Notice>}
      {one(q.tickets) === "sent" && <Notice tone="success">Your tickets are on their way to your email. Earlier QR codes no longer work.</Notice>}
      {one(q.tickets) === "failed" && <Notice tone="warning">We could not resend those tickets. Refresh this page and try again, or message us.</Notice>}
      {one(q.withdraw) === "done" && <Notice tone="success">Your application is withdrawn. Any unpaid invoice for it is cancelled.</Notice>}
      {one(q.withdraw) === "failed" && <Notice tone="warning">We could not withdraw that application. If you have paid, message us about a refund.</Notice>}

      {empty ? (
        <EmptyState />
      ) : (
        <div className="grid gap-5 md:gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-5 md:gap-6 lg:col-span-7">
            <Panel title="To pay" icon="wallet" count={toPay.length}>
              {toPay.length === 0 ? (
                <p className="text-grey-700">You are all paid up.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-grey-200">
                  {toPay.map((i) => <InvoiceRow key={i.id} invoice={i} demo={demo} />)}
                </ul>
              )}
            </Panel>
            <Panel title="Your requests" icon="enquiries" count={portal.enquiries.length}>
              {portal.enquiries.length === 0 ? (
                <p className="text-grey-700">No requests yet.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-grey-200">
                  {portal.enquiries.map((e) => <EnquiryRow key={e.reference} enquiry={e} />)}
                </ul>
              )}
            </Panel>
          </div>
          <div className="flex flex-col gap-5 md:gap-6 lg:col-span-5">
            <Panel title="Training" icon="calendar" count={portal.registrations.length}>
              {portal.registrations.length === 0 ? (
                <p className="text-grey-700">
                  No seats yet. <Link href="/services/training" className="font-semibold text-burgundy-700 underline underline-offset-4">See open cohorts</Link>
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {portal.registrations.map((r) => <RegistrationCard key={r.reference} registration={r} />)}
                </ul>
              )}
            </Panel>
            {orders.length > 0 && (
              <Panel title="Tickets" icon="ticket" count={orders.length}>
                <ul className="flex flex-col gap-3">
                  {orders.map((o) => <OrderCard key={o.id} order={o} />)}
                </ul>
              </Panel>
            )}
            {stalls.length > 0 && (
              <Panel title="Vendor spaces" icon="sparkle" count={stalls.length}>
                <ul className="flex flex-col gap-3">
                  {stalls.map((v) => <StallCard key={v.id} stall={v} />)}
                </ul>
              </Panel>
            )}
            {employer && <EmployerPanel employer={employer} />}
            {jobs.length > 0 && (
              <Panel title="Job applications" icon="enquiries" count={jobs.length}>
                <ul className="flex flex-col gap-3">
                  {jobs.map((j) => <JobCard key={j.id} job={j} />)}
                </ul>
              </Panel>
            )}
            {portal.applications.length > 0 && (
              <Panel title="HerHaven" icon="sparkle" count={portal.applications.length}>
                <ul className="flex flex-col gap-3">
                  {portal.applications.map((a) => <ApplicationCard key={a.reference} application={a} demo={demo} />)}
                </ul>
              </Panel>
            )}
            {settled.length > 0 && (
              <Panel title="Paid" icon="clock" count={settled.length}>
                <ul className="flex flex-col divide-y divide-grey-200">
                  {settled.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{i.description}</p>
                        <p className="text-small text-grey-500">{i.unit} · {i.number}</p>
                      </div>
                      <div className="text-right">
                        <p className="tabular font-semibold">{formatNaira(BigInt(i.totalKobo))}</p>
                        <StatusBadge status={(PAYMENT_STATUS[i.paymentStatus] ?? PAYMENT_STATUS.paid!).tone}>{(PAYMENT_STATUS[i.paymentStatus] ?? PAYMENT_STATUS.paid!).label}</StatusBadge>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-tile bg-white/10 p-3 md:p-4">
      <dt className="text-micro text-pink-100">{label}</dt>
      <dd className="tabular mt-1 font-display text-[1.25rem] leading-none md:text-[1.75rem]">{value}</dd>
    </div>
  );
}

function Notice({ tone, children }: { tone: "success" | "warning"; children: React.ReactNode }) {
  return (
    <p role="status" className={cn("rounded-card px-4 py-3 text-small font-semibold", tone === "success" ? "bg-success-50 text-success-700" : "bg-warning-50 text-warning-700")}>
      {children}
    </p>
  );
}

function Panel({ title, icon, count, children }: { title: string; icon: IconName; count: number; children: React.ReactNode }) {
  const id = `panel-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={PANEL}>
      <div className="mb-5 flex items-center gap-3">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-tile bg-pink-50 text-burgundy-700">
          <AdminIcon name={icon} size={20} />
        </span>
        <h2 id={id} className="font-display text-[1.375rem] tracking-[-0.01em]">{title}</h2>
        <span className="tabular ml-auto rounded-pill bg-grey-100 px-2.5 py-0.5 text-micro font-semibold text-grey-700">{count}</span>
      </div>
      {children}
    </section>
  );
}

function InvoiceRow({ invoice: i, demo }: { invoice: PortalInvoice; demo: boolean }) {
  const amount = formatNaira(BigInt(i.outstandingKobo));
  const st = PAYMENT_STATUS[i.paymentStatus] ?? PAYMENT_STATUS.unpaid!;
  return (
    <li className="flex flex-wrap items-center gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{i.description}</p>
        <p className="text-small text-grey-500">{i.unit} · {i.number} · {formatDate(new Date(i.issuedAt))}</p>
        <StatusBadge status={st.tone} className="mt-2">{st.label}</StatusBadge>
      </div>
      <div className="flex items-center gap-3">
        <p className="tabular font-display text-[1.375rem]">{amount}</p>
        {demo ? (
          <Button type="button" disabled>Pay {amount}</Button>
        ) : (
          <form action={payInvoiceAction}>
            <input type="hidden" name="invoiceId" value={i.id} />
            <Button type="submit">Pay {amount}</Button>
          </form>
        )}
      </div>
    </li>
  );
}

function EnquiryRow({ enquiry: e }: { enquiry: PortalEnquiry }) {
  const st = ENQUIRY_STATUS[e.status] ?? ENQUIRY_STATUS.new!;
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{serviceLabel(e.service)}</p>
          <p className="text-small text-grey-500">{e.unit} · <span className="tabular">{e.reference}</span> · {formatDate(new Date(e.createdAt))}</p>
        </div>
        <StatusBadge status={st.tone}>{st.label}</StatusBadge>
      </div>
      {st.step >= 0 && (
        <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label={`Progress: ${st.label}`}>
          {ENQUIRY_STEPS.map((label, n) => (
            <li key={label} className="flex flex-col gap-1">
              <span aria-hidden="true" className={cn("h-1.5 rounded-pill", n <= st.step ? "bg-burgundy-700" : "bg-grey-200")} />
              <span className={cn("hidden text-micro sm:block", n <= st.step ? "text-grey-950" : "text-grey-500")}>{label}</span>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

function RegistrationCard({ registration: r }: { registration: PortalRegistration }) {
  const st = REGISTRATION_STATUS[r.status] ?? REGISTRATION_STATUS.held!;
  const holding = (r.status === "held" || r.status === "offered") && r.holdExpiresAt;
  return (
    <li className="rounded-card bg-porcelain p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{r.programme}</p>
          <p className="text-small text-grey-500">{r.cohort} · {r.location}</p>
        </div>
        <StatusBadge status={st.tone}>{st.label}</StatusBadge>
      </div>
      <p className="mt-3 text-small text-grey-700">
        {r.startsOn === r.endsOn ? day(r.startsOn) : `${day(r.startsOn)} to ${day(r.endsOn)}`} · <span className="tabular">{r.reference}</span>
      </p>
      <p className="mt-2 text-small text-grey-700">
        {st.next}
        {holding && <> Hold ends at <strong className="tabular">{formatTime(new Date(r.holdExpiresAt!))}</strong>.</>}
      </p>
      {r.certificate && (
        <Link href={`/verify/${r.certificate}`} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-pill bg-white px-4 text-small font-semibold text-burgundy-700 shadow-panel hover:bg-pink-50">
          View your certificate <span className="tabular text-grey-500">{r.certificate}</span>
        </Link>
      )}
    </li>
  );
}

function ApplicationCard({ application: a, demo }: { application: PortalApplication; demo: boolean }) {
  const base = APPLICATION_STATUS[a.status] ?? APPLICATION_STATUS.submitted!;
  const label = a.status === "accepted" && a.paid === false ? "Accepted, awaiting payment" : base.label;
  const next = a.status === "accepted" && a.paid === false ? "Your place is confirmed once the fee is paid. Use Pay above." : base.next;
  const canWithdraw = ["submitted", "under_review", "waitlisted"].includes(a.status) || (a.status === "accepted" && a.paid !== true);
  return (
    <li className="rounded-card bg-porcelain p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{a.programme}</p>
          <p className="text-small text-grey-500">{a.cohort} · starts {day(a.startsOn)} · <span className="tabular">{a.reference}</span></p>
        </div>
        <StatusBadge status={a.status === "accepted" && a.paid === false ? "warning" : base.tone}>{label}</StatusBadge>
      </div>
      <p className="mt-2 text-small text-grey-700">{next}</p>
      {canWithdraw && !demo && (
        <details className="mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">
            Withdraw<span className="sr-only"> application {a.reference}</span>
          </summary>
          <form action={withdrawApplicationAction} className="mt-2 flex flex-wrap items-center gap-3">
            <input type="hidden" name="reference" value={a.reference} />
            <p className="text-small text-grey-700">This gives up your place or your spot in the queue.</p>
            <Button type="submit" variant="destructive">Withdraw {a.reference}</Button>
          </form>
        </details>
      )}
    </li>
  );
}

const ORDER: Record<string, { tone: "success" | "warning" | "info" | "danger" | "neutral"; label: string; next: string }> = {
  reserved: { tone: "warning", label: "Held", next: "Pay before the hold runs out to keep these tickets. Use Pay above." },
  awaiting_review: { tone: "info", label: "Checking payment", next: "Your tickets are kept while we confirm your payment." },
  confirmed: { tone: "success", label: "Confirmed", next: "Your tickets are in your email. Each QR code works once." },
  cancelled: { tone: "danger", label: "Cancelled", next: "This order was cancelled." },
};

function OrderCard({ order: o }: { order: MyOrder }) {
  const s = ORDER[o.status] ?? ORDER.confirmed!;
  return (
    <li className="rounded-card bg-porcelain p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{o.event}</p>
          <p className="text-small text-grey-500">{formatDate(o.startsAt)}, {formatTime(o.startsAt)} · {o.tickets || ""}{o.tickets ? (o.tickets === 1 ? " ticket · " : " tickets · ") : ""}<span className="tabular">{o.reference}</span></p>
        </div>
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
      </div>
      <p className="mt-2 text-small text-grey-700">{s.next}</p>
      {o.status === "confirmed" && o.startsAt > new Date() && (
        <form action={resendMyTicketsAction} className="mt-1">
          <input type="hidden" name="orderId" value={o.id} />
          <button type="submit" className="inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">
            Email my tickets again<span className="sr-only"> for {o.reference}</span>
          </button>
        </form>
      )}
    </li>
  );
}

const STALL: Record<string, { tone: "success" | "warning" | "info" | "danger" | "neutral"; label: string; next: string }> = {
  submitted: { tone: "info", label: "Received", next: "A person reviews every application. We email you the decision." },
  under_review: { tone: "info", label: "Being reviewed", next: "We email you the decision." },
  approved: { tone: "warning", label: "Approved", next: "Your pay link is on its way by email." },
  awaiting_payment: { tone: "warning", label: "Pay to keep your space", next: "Use Pay above before the deadline, or the space goes to the next vendor." },
  confirmed: { tone: "success", label: "Confirmed", next: "Paid. We will confirm your exact space before the day." },
  space_assigned: { tone: "success", label: "Space assigned", next: "We will send set-up times before the day." },
  completed: { tone: "neutral", label: "Completed", next: "Thank you for selling with us." },
  rejected: { tone: "neutral", label: "Not this time", next: "We could not offer a space for this event." },
  cancelled: { tone: "danger", label: "Released", next: "This space was released. Message us if you think this is a mistake." },
  refunded: { tone: "neutral", label: "Refunded", next: "Your payment was refunded." },
};

function StallCard({ stall: v }: { stall: MyVendorApplication }) {
  const s = STALL[v.status] ?? STALL.submitted!;
  return (
    <li className="rounded-card bg-porcelain p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{v.businessName}</p>
          <p className="text-small text-grey-500">{v.event} · {formatDate(v.startsAt)}{v.space ? ` · Space ${v.space}` : ""} · <span className="tabular">{v.reference}</span></p>
        </div>
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
      </div>
      <p className="mt-2 text-small text-grey-700">
        {s.next}{v.status === "awaiting_payment" && v.payBy ? ` Deadline: ${formatDate(v.payBy)}, ${formatTime(v.payBy)}.` : ""}
      </p>
    </li>
  );
}

/** REC-106: the candidate sees a plain label, never internal stages or notes. */
function JobCard({ job: j }: { job: MyApplication }) {
  return (
    <li className="rounded-card bg-porcelain p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/jobs/${j.slug}`} className="font-semibold underline-offset-4 hover:underline">{j.vacancy}</Link>
          <p className="text-small text-grey-500">Applied {formatDate(j.createdAt)} · <span className="tabular">{j.reference}</span></p>
        </div>
        <StatusBadge status={j.label === "Hired" || j.label === "Offer" ? "success" : j.open ? "info" : "neutral"}>{j.label}</StatusBadge>
      </div>
      {j.interview && (
        <p className="mt-2 text-small text-grey-700">Interview {formatDate(j.interview.startsAt)} at {formatTime(j.interview.startsAt)}, {j.interview.mode === "in_person" ? "in person" : j.interview.mode}{j.interview.location ? ` · ${j.interview.location}` : ""}.</p>
      )}
      {j.open && (
        <form action={withdrawJobApplicationAction} className="mt-2">
          <input type="hidden" name="applicationId" value={j.id} />
          <button type="submit" className="min-h-11 text-small font-semibold text-grey-700 underline underline-offset-4">Withdraw my application</button>
        </form>
      )}
    </li>
  );
}

/** REC-006, REC-206: the employer sees their vacancies and only the candidates shared with them, while each share lasts. */
function EmployerPanel({ employer: e }: { employer: MyEmployer }) {
  return (
    <Panel title={e.organisation} icon="customers" count={e.shared.length}>
      {e.status !== "verified" ? (
        <p className="text-small text-grey-700">We are checking your organisation (reference <span className="tabular">{e.reference}</span>). Once verified, your roles and shortlisted candidates show here.</p>
      ) : (
        <>
          {e.vacancies.length > 0 && (
            <ul className="mb-5 flex flex-col divide-y divide-grey-200">
              {e.vacancies.map((v) => (
                <li key={v.slug} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate font-semibold">{v.title}</span>
                  <span className="text-small text-grey-500">{v.applications} applied · {VACANCY_STATUS[v.status].label}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mb-2 text-small font-semibold text-grey-500">Shared with you</h3>
          {e.shared.length === 0 ? <p className="text-small text-grey-700">No candidates shared yet. Your recruiter shares a shortlist here.</p> : (
            <ul className="flex flex-col gap-3">
              {e.shared.map((c) => (
                <li key={c.shareId} className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-porcelain p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-small text-grey-500">{c.vacancy}{c.location ? ` · ${c.location}` : ""} · {STAGE_LABEL[c.stage]} · visible until {formatDate(c.expiresAt)}</p>
                  </div>
                  {c.scope !== "profile" && <a href={`/account/shared-cv/${c.shareId}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-input bg-white px-4 text-small font-semibold ring-1 ring-grey-200 hover:ring-burgundy-700">Open CV</a>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}

function EmptyState() {
  return (
    <section className={cn(PANEL, "grid gap-6 md:grid-cols-3")}>
      {[
        { title: "Book a clean", body: "Homes, offices and deep cleans in Calabar.", href: "/services/crystal-clean", cta: "Request my clean" },
        { title: "Join a training", body: "Small cohorts, practical skills.", href: "/services/training", cta: "See open cohorts" },
        { title: "Work with Thelma", body: "Coaching, speaking and consulting.", href: "/work-with-thelma", cta: "Start a conversation" },
      ].map((c) => (
        <div key={c.title} className="flex flex-col gap-2 rounded-card bg-porcelain p-5">
          <h2 className="font-display text-[1.375rem]">{c.title}</h2>
          <p className="text-small text-grey-700">{c.body}</p>
          <ButtonLink href={c.href} variant="secondary" className="mt-auto self-start" arrow>{c.cta}</ButtonLink>
        </div>
      ))}
    </section>
  );
}
