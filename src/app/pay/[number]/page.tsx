import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { PayOnline } from "@/components/pay/pay-online";
import { PaymentReturn } from "@/components/pay/payment-return";
import { PayByTransfer } from "@/components/pay/pay-by-transfer";
import { Wordmark } from "@/components/public/wordmark";
import { DemoLabel, StatusBadge, type Status } from "@/components/ui/labels";
import { kickTickets } from "@/domain/evt/kick";
import { orderForInvoice } from "@/domain/evt/tickets";
import { getGuestInvoice, type GuestInvoice } from "@/domain/fin/bank-transfers";
import { confirmReturn } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";
import { formatDay, registrationForInvoice } from "@/domain/ops/training";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { formatNaira } from "@/lib/money";
import { whatsappLink } from "@/lib/site";
import { formatDate, formatTime } from "@/lib/time";

// The token is in the URL: never index, never pass it on as a referrer.
export const metadata: Metadata = { title: "Pay your invoice", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const PAYMENT: Record<string, { tone: Status; label: string }> = {
  unpaid: { tone: "neutral", label: "Unpaid" },
  partially_paid: { tone: "warning", label: "Part paid" },
  paid: { tone: "success", label: "Paid" },
  pending: { tone: "info", label: "Payment pending" },
};

function demoInvoice(number: string): GuestInvoice {
  return {
    invoiceId: "00000000-0000-4000-8000-00000000f001", number, unitName: "Crystal Clean", description: "Office deep clean, 50% deposit",
    currency: "NGN", totalKobo: "6000000", outstandingKobo: "6000000", paymentStatus: "unpaid", invoiceStatus: "issued",
    accounts: [{ bank: "Demo Bank", name: "Demo account name", number: "0000000000" }], transfers: [],
    linkExpiresAt: new Date(Date.now() + 90 * 86_400_000),
  };
}

/** FND-PAY-10 guest pay page: the invoice number alone never opens it; the token in ?t= must belong to it. */
export default async function PayPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ t?: string; open?: string; reference?: string }> }) {
  const { number: raw } = await params;
  const { t, open, reference } = await searchParams;
  const number = decodeURIComponent(raw).toUpperCase();
  let inv: GuestInvoice | null = null;
  let demo = false;
  if (databaseConfigured()) inv = await getGuestInvoice(number, t);
  else if (demoAllowed() && t === "demo" && /^INV-\d{4}-\d{6}$/.test(number)) {
    inv = demoInvoice(number);
    demo = true;
  }
  if (!inv || inv.invoiceStatus === "void") notFound();
  const provider = demo ? null : getPaymentProvider();
  // Back from Paystack: settle from Verify now, then read the invoice again so the page shows the truth.
  const returned = provider && typeof reference === "string" ? await confirmReturn(provider, inv.invoiceId, reference) : null;
  if (returned) {
    if (returned === "paid") kickTickets();
    inv = (await getGuestInvoice(number, t)) ?? inv;
  }
  const pay = PAYMENT[inv.paymentStatus] ?? { tone: "neutral" as const, label: inv.paymentStatus };
  const paid = BigInt(inv.totalKobo) - BigInt(inv.outstandingKobo);
  // Training (TRN-002): say how long the seat is held, so nobody pays for a seat that is gone.
  const seat = demo ? null : await registrationForInvoice(inv.invoiceId).catch(() => null);
  // Tickets (EVT-003): the same, for a 10 minute ticket hold.
  const order = demo || seat ? null : await orderForInvoice(inv.invoiceId).catch(() => null);

  const holdGone = [seat?.status, order?.status].some((s) => s === "expired" || s === "cancelled")
    || (order?.status === "reserved" && order.expiresAt !== null && order.expiresAt <= new Date());
  const transferWaiting = inv.transfers.some((x) => x.status === "submitted");
  const online = provider !== null && !holdGone && BigInt(inv.outstandingKobo) > 0n && returned !== "checking" && returned !== "review";

  return (
    <main className="min-h-svh bg-porcelain py-10">
      <div className="mx-auto max-w-xl px-5">
        <Link href="/" aria-label="ThelmaSays home" className="inline-flex min-h-11 items-center">
          <Wordmark />
        </Link>
        <div className="mt-8 rounded-media bg-white p-7 md:p-10">
          <div className="flex items-center justify-between gap-4">
            <p className="eyebrow text-grey-500">{inv.unitName} invoice</p>
            {demo && <DemoLabel />}
          </div>
          <h1 className="tabular mt-4 font-display text-h2 text-burgundy-700">{inv.number}</h1>
          <p className="mt-2 text-grey-700">{inv.description}</p>
          <div className="mt-5">
            <StatusBadge status={pay.tone}>{pay.label}</StatusBadge>
          </div>
          {returned && <PaymentReturn result={returned} reference={reference!} />}
          {seat && <SeatNotice seat={seat} online={online} />}
          {order && <TicketNotice order={order} online={online} />}
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t hairline pt-6">
            <div>
              <dt className="text-small text-grey-500">To pay now</dt>
              <dd className="tabular mt-1 text-[1.75rem] leading-none font-semibold">{formatNaira(BigInt(inv.outstandingKobo))}</dd>
            </div>
            <div>
              <dt className="text-small text-grey-500">Invoice total</dt>
              <dd className="tabular mt-1 text-lg font-semibold">{formatNaira(BigInt(inv.totalKobo))}</dd>
              {paid > 0n && <dd className="tabular text-small text-grey-500">{formatNaira(paid)} paid</dd>}
            </div>
          </dl>
          {online && (
            <div className="mt-8">
              {provider.testMode && <p className="mb-3 rounded-card bg-warning-50 p-3 text-small font-semibold text-warning-700">Test mode: no real money moves.</p>}
              {transferWaiting ? (
                <p className="rounded-card bg-pink-50 p-4 text-small text-grey-950">We are checking your transfer. You do not need to pay again.</p>
              ) : (
                <>
                  <PayOnline endpoint="/api/payments/invoice" payload={{ number: inv.number, token: t ?? "" }} label={`Pay ${formatNaira(BigInt(inv.outstandingKobo))} now`} size="lg" />
                  <p className="mt-2 text-center text-small text-grey-500">Card, bank transfer or USSD on Paystack&apos;s secure page. Confirmed straight away.</p>
                </>
              )}
            </div>
          )}
          <PayByTransfer
            secondary={online}
            number={inv.number}
            token={t ?? ""}
            outstandingKobo={inv.outstandingKobo}
            accounts={inv.accounts}
            transfers={inv.transfers}
            autoOpen={open === "1" && !online && !returned && !holdGone}
          />
          <a href={whatsappLink(`Hello ${inv.unitName}, I have a question about invoice ${inv.number}.`)} target="_blank" rel="noopener noreferrer" className="link-soft mt-6">
            Questions? Message us on WhatsApp
          </a>
          <p className="mt-4 text-small text-grey-500">This private link works until {formatDate(inv.linkExpiresAt)}. Do not share it.</p>
        </div>
      </div>
    </main>
  );
}

function SeatNotice({ seat, online }: { seat: NonNullable<Awaited<ReturnType<typeof registrationForInvoice>>>; online: boolean }) {
  const what = `${seat.programmeTitle}, ${seat.cohortName}, starts ${formatDay(seat.startsOn)}`;
  const text: Record<string, string> = {
    held: seat.holdExpiresAt ? `Your seat is held until ${formatTime(seat.holdExpiresAt)}. ${online ? "Pay now, or upload" : "Upload"} your ${online ? "transfer receipt" : "receipt"} before then and it stays yours${online ? "" : " while we check"}.` : "Your seat is held.",
    offered: seat.holdExpiresAt ? `A seat is yours until ${formatDate(seat.holdExpiresAt)} at ${formatTime(seat.holdExpiresAt)}.` : "A seat is yours for 24 hours.",
    awaiting_review: "Your seat is kept while we confirm your payment.",
    confirmed: "You are registered. We will send joining details before the start.",
    expired: "The hold on this seat ran out. Message us before paying so we can check a seat is free.",
    cancelled: "This registration was cancelled. Message us if you have questions.",
  };
  const good = seat.status === "confirmed";
  return (
    <div className={`mt-6 rounded-card p-4 text-small ${good ? "bg-success-50 text-success-700" : seat.status === "expired" || seat.status === "cancelled" ? "bg-danger-50 text-danger-700" : "bg-pink-50 text-grey-950"}`}>
      <p className="font-semibold">{what}</p>
      <p className="mt-1">{text[seat.status] ?? ""} Reference {seat.reference}.</p>
    </div>
  );
}

function TicketNotice({ order, online }: { order: NonNullable<Awaited<ReturnType<typeof orderForInvoice>>>; online: boolean }) {
  const what = `${order.tickets} ${order.tickets === 1 ? "ticket" : "tickets"} for ${order.eventName}, ${formatDate(order.startsAt)}`;
  const text: Record<string, string> = {
    reserved: order.expiresAt ? `Your tickets are held until ${formatTime(order.expiresAt)}. ${online ? "Pay now, or upload" : "Upload"} your ${online ? "transfer receipt" : "receipt"} before then and they stay yours${online ? "" : " while we check"}.` : "Your tickets are held.",
    awaiting_review: "Your tickets are kept while we confirm your payment.",
    confirmed: "Paid. Your tickets are in your email.",
    expired: "The hold on these tickets ran out. Message us before paying so we can check tickets are still available.",
    cancelled: "This order was cancelled. Message us if you have questions.",
  };
  const good = order.status === "confirmed";
  const bad = order.status === "expired" || order.status === "cancelled";
  return (
    <div className={`mt-6 rounded-card p-4 text-small ${good ? "bg-success-50 text-success-700" : bad ? "bg-danger-50 text-danger-700" : "bg-pink-50 text-grey-950"}`}>
      <p className="font-semibold">{what}</p>
      <p className="mt-1">{text[order.status] ?? ""} Order {order.reference}.</p>
    </div>
  );
}
