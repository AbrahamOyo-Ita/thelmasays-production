import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { DemoLabel, StatusBadge, type Status } from "@/components/ui/labels";
import { Wordmark } from "@/components/public/wordmark";
import { getGuestEnquiryStatus, type GuestEnquiryStatus } from "@/domain/crm/guest-status";
import { getGuestBookingStatus, type GuestBookingStatus } from "@/domain/crm/guest-status";
import { CLEANING_SERVICES, TIME_WINDOWS } from "@/domain/ops/cleaning-options";
import type { EnquiryStatus } from "@/domain/crm/enquiry-status";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { whatsappLink } from "@/lib/site";
import { formatDate, formatTime } from "@/lib/time";
import { buttonClass } from "@/components/ui/button";
import { formatNaira } from "@/lib/money";
import { AcceptQuote, ChangeRequest, GuestDispute, GuestReview } from "@/components/public/guest-booking-actions";
import { PayOnline } from "@/components/pay/pay-online";
import { PaymentReturn } from "@/components/pay/payment-return";
import { confirmReturn } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";

// The token is in the URL: never index, never send it on as a referrer.
export const metadata: Metadata = { title: "Request status", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const STEPS = ["Received", "Being reviewed", "Quote sent", "Confirmed"] as const;
const GUEST: Record<Exclude<EnquiryStatus, "spam">, { step: number; label: string; tone: Status; next: string }> = {
  new: { step: 0, label: "Received", tone: "info", next: "A manager reviews your request and sends a quote, usually within one working day." },
  in_progress: { step: 1, label: "Being reviewed", tone: "warning", next: "We are checking the details. We may call or message you to confirm a few things." },
  quoted: { step: 2, label: "Quote sent", tone: "info", next: "Your quote is on its way by WhatsApp or email. Reply there to accept it or ask a question." },
  won: { step: 3, label: "Confirmed", tone: "success", next: "Your clean is confirmed. We will send the team details before the day." },
  lost: { step: -1, label: "Closed", tone: "neutral", next: "This request is closed. If you still need a clean, message us and we will pick it up again." },
};

function demoStatus(reference: string): GuestEnquiryStatus {
  const now = new Date();
  return {
    reference, unitName: "Crystal Clean", serviceKey: "deep", status: "new", createdAt: now,
    preferredDate: null, timeWindow: null, area: null, linkExpiresAt: new Date(now.getTime() + 90 * 86400_000),
  };
}

/** FND-ID-02 / SEC-06: a reference alone never opens a record. The token in ?t= must belong to it. */
export default async function StatusPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ t?: string; state?: string; reference?: string }> }) {
  const { reference } = await params;
  const { t, state, reference: paidWith } = await searchParams;
  const ref = decodeURIComponent(reference).toUpperCase();
  const now = new Date();

  let data: GuestEnquiryStatus | null;
  let demo = false;
  if (databaseConfigured()) {
    data = await getGuestEnquiryStatus(ref, t);
  } else if (!demoAllowed()) {
    data = null;
  } else {
    // No database (preview deployments): only the demo token opens a labelled demo status (D-030).
    demo = t === "demo" && /^CC-[2-9A-HJKMNP-TV-Z]{5}$/.test(ref);
    data = demo ? demoStatus(ref) : null;
  }
  if (!data || data.status === "spam") notFound();

  let booking: GuestBookingStatus | null = databaseConfigured()
    ? await getGuestBookingStatus(ref, t)
    : demo && ["quoted", "awaiting_payment", "confirmed", "completed"].includes(state ?? "")
      ? {
          bookingId: "demo", status: state!, quoteId: "demo", quoteStatus: state === "quoted" ? "viewed" : "accepted",
          quoteVersion: 1, totalKobo: 12_000_000n, depositKobo: 6_000_000n,
          quoteExpiresAt: new Date(now.getTime() + 7 * 86400_000), terms: null,
          lines: [{ kind: "service", label: "Office clean (demo)", quantity: 1, unitPriceKobo: "12000000", amountKobo: "12000000" }],
          depositInvoiceId: null, paymentStatus: state === "confirmed" || state === "completed" ? "partially_paid" : "unpaid",
          scheduledStartAt: null, scheduledEndAt: null, completedAt: state === "completed" ? new Date() : null,
          reviewSubmitted: false, changeRequested: false,
        } : null;

  const provider = demo ? null : getPaymentProvider();
  // Back from Paystack: settle from Verify now, then read the booking again (D-082).
  const returned = provider && booking?.depositInvoiceId && typeof paidWith === "string" ? await confirmReturn(provider, booking.depositInvoiceId, paidWith) : null;
  if (returned) booking = (await getGuestBookingStatus(ref, t)) ?? booking;

  const g = GUEST[data.status];
  const service = CLEANING_SERVICES.find((s) => s.value === data.serviceKey)?.title ?? "Cleaning";
  const slot = TIME_WINDOWS.find((w) => w.value === data.timeWindow)?.title;
  const preferred = data.preferredDate ? formatDate(new Date(`${data.preferredDate}T12:00:00+01:00`)) : null;

  return (
    <main className="min-h-svh bg-porcelain py-10">
      <div className="mx-auto max-w-xl px-5">
        <Link href="/" aria-label="ThelmaSays home" className="inline-flex min-h-11 items-center">
          <Wordmark />
        </Link>
        <div className="mt-8 rounded-media bg-white p-7 md:p-10">
          <div className="flex items-center justify-between gap-4">
            <p className="eyebrow text-grey-500">{data.unitName} request</p>
            {demo && <DemoLabel />}
          </div>
          <h1 className="tabular mt-4 font-display text-h1 text-burgundy-700">{data.reference}</h1>
          <div className="mt-5 flex flex-wrap gap-2">
            <StatusBadge status={g.tone}>{g.label}</StatusBadge>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-small">
            <div>
              <dt className="text-grey-500">Service</dt>
              <dd className="mt-1 font-semibold text-grey-950">{service}</dd>
            </div>
            <div>
              <dt className="text-grey-500">Sent</dt>
              <dd className="mt-1 font-semibold text-grey-950">{formatDate(data.createdAt)}</dd>
            </div>
            {preferred && (
              <div>
                <dt className="text-grey-500">Preferred day</dt>
                <dd className="mt-1 font-semibold text-grey-950">
                  {preferred}
                  {slot ? `, ${slot.toLowerCase()}` : ""}
                </dd>
              </div>
            )}
            {data.area && (
              <div>
                <dt className="text-grey-500">Area</dt>
                <dd className="mt-1 font-semibold text-grey-950">{data.area}</dd>
              </div>
            )}
          </dl>
          {g.step >= 0 && (
            <ol className="mt-8" aria-label="Progress">
              {STEPS.map((s, i) => {
                const done = i < g.step;
                const now = i === g.step;
                return (
                  <li key={s} className="flex items-center gap-4 border-t hairline py-3.5" aria-current={now ? "step" : undefined}>
                    <span
                      aria-hidden="true"
                      className={now || done ? "size-2.5 rounded-full bg-burgundy-700" : "size-2.5 rounded-full border border-grey-300"}
                    />
                    <span className={now ? "font-semibold text-grey-950" : done ? "text-grey-700" : "text-grey-500"}>{s}</span>
                    {now && <span className="ml-auto text-small text-grey-500">Now</span>}
                    {done && <span className="sr-only">(done)</span>}
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-6 rounded-card bg-pink-50 p-4 text-small text-grey-950">{g.next}</p>
          {returned && <PaymentReturn result={returned} reference={paidWith!} />}
          {booking && <div className="mt-8 space-y-6">
            <section aria-labelledby="booking-progress" className="border-t hairline pt-6">
              <h2 id="booking-progress" className="font-display text-h3">Your booking</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusBadge status={booking.status === "completed" ? "success" : booking.status === "cancelled" ? "neutral" : "info"}>
                  {booking.status.replaceAll("_", " ")}
                </StatusBadge>
                {booking.paymentStatus && <StatusBadge status={booking.paymentStatus === "partially_paid" || booking.paymentStatus === "paid" ? "success" : "warning"}>
                  {booking.paymentStatus.replaceAll("_", " ")}
                </StatusBadge>}
              </div>
              {booking.scheduledStartAt && <p className="mt-3 text-small text-grey-700">Scheduled for {formatDate(booking.scheduledStartAt)}, {formatTime(booking.scheduledStartAt)}.</p>}
            </section>
            {booking.quoteId && booking.totalKobo !== null && <section aria-labelledby="quote-heading" className="rounded-media bg-pink-50 p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 id="quote-heading" className="font-display text-h3">Your quote</h2>
                <StatusBadge status={booking.quoteStatus === "accepted" ? "success" : booking.quoteStatus === "expired" ? "danger" : "info"}>
                  {booking.quoteStatus ?? "Draft"}
                </StatusBadge>
              </div>
              <p className="mt-1 text-small text-grey-700">Version {booking.quoteVersion}{booking.quoteExpiresAt && ` · Valid until ${formatDate(booking.quoteExpiresAt)}`}</p>
              <dl className="mt-5 divide-y divide-pink-100">
                {booking.lines.map((line, index) => <div key={index} className="flex justify-between gap-4 py-3 text-small">
                  <dt>{line.label} × {line.quantity}</dt><dd className="tabular font-semibold">{formatNaira(BigInt(line.amountKobo))}</dd>
                </div>)}
                <div className="flex justify-between gap-4 py-4 font-semibold"><dt>Total</dt><dd className="tabular">{formatNaira(booking.totalKobo)}</dd></div>
              </dl>
              {booking.terms && <p className="mt-3 whitespace-pre-wrap text-small text-grey-700">{booking.terms}</p>}
              {!demo && t && ["sent","viewed"].includes(booking.quoteStatus ?? "") && <div className="mt-5"><AcceptQuote reference={ref} token={t} keyValue={randomUUID()} /></div>}
              {!demo && t && booking.status === "awaiting_payment" && booking.depositInvoiceId && booking.depositKobo !== null && returned !== "checking" && returned !== "review" && <div className="mt-5">
                {provider?.testMode && <p className="mb-3 text-small font-semibold text-warning-700">Test mode: no real money moves.</p>}
                <PayOnline endpoint="/api/payments/guest" payload={{ reference: ref, token: t, invoiceId: booking.depositInvoiceId }}
                  label={`Pay ${formatNaira(booking.depositKobo)} deposit`} />
              </div>}
            </section>}
            {!demo && t && !booking.changeRequested && ["awaiting_payment","confirmed","assigned"].includes(booking.status) && <section aria-labelledby="change-heading">
              <h2 id="change-heading" className="font-display text-h3">Need a change?</h2>
              <div className="mt-4 grid gap-4"><ChangeRequest reference={ref} token={t} kind="reschedule" keyValue={randomUUID()} /><ChangeRequest reference={ref} token={t} kind="cancel" keyValue={randomUUID()} /></div>
            </section>}
            {booking.changeRequested && <p className="rounded-card bg-warning-50 p-4 text-small text-warning-700">Your change request is awaiting review.</p>}
            {!demo && t && booking.status === "completed" && !booking.reviewSubmitted && <section id="review" aria-labelledby="review-heading" className="scroll-mt-24">
              <h2 id="review-heading" className="font-display text-h3">How did we do?</h2>
              <div className="mt-4"><GuestReview reference={ref} token={t} keyValue={randomUUID()} /></div>
            </section>}
            {!demo && t && booking.status === "completed" && booking.completedAt && booking.completedAt.getTime() > now.getTime() - 48 * 3600_000 && <section aria-labelledby="dispute-heading">
              <h2 id="dispute-heading" className="font-display text-h3">Something wrong?</h2>
              <p className="mt-1 text-small text-grey-700">You can open a dispute within 48 hours of completion.</p>
              <div className="mt-4"><GuestDispute reference={ref} token={t} keyValue={randomUUID()} /></div>
            </section>}
          </div>}
          <a
            href={whatsappLink(`Hello ${data.unitName}, my request reference is ${data.reference}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonClass("secondary", "md")} mt-6`}
          >
            Message us on WhatsApp
          </a>
          <p className="mt-6 text-small text-grey-500">This private link works until {formatDate(data.linkExpiresAt)}. Do not share it.</p>
        </div>
      </div>
    </main>
  );
}
