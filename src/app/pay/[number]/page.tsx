import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PayByTransfer } from "@/components/pay/pay-by-transfer";
import { Wordmark } from "@/components/public/wordmark";
import { DemoLabel, StatusBadge, type Status } from "@/components/ui/labels";
import { orderForInvoice } from "@/domain/evt/tickets";
import { getGuestInvoice, type GuestInvoice } from "@/domain/fin/bank-transfers";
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
export default async function PayPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ t?: string; open?: string }> }) {
  const { number: raw } = await params;
  const { t, open } = await searchParams;
  const number = decodeURIComponent(raw).toUpperCase();
  let inv: GuestInvoice | null = null;
  let demo = false;
  if (databaseConfigured()) inv = await getGuestInvoice(number, t);
  else if (demoAllowed() && t === "demo" && /^INV-\d{4}-\d{6}$/.test(number)) {
    inv = demoInvoice(number);
    demo = true;
  }
  if (!inv || inv.invoiceStatus === "void") notFound();
  const pay = PAYMENT[inv.paymentStatus] ?? { tone: "neutral" as const, label: inv.paymentStatus };
  const paid = BigInt(inv.totalKobo) - BigInt(inv.outstandingKobo);
  // Training (TRN-002): say how long the seat is held, so nobody pays for a seat that is gone.
  const seat = demo ? null : await registrationForInvoice(inv.invoiceId).catch(() => null);
  // Tickets (EVT-003): the same, for a 10 minute ticket hold.
  const order = demo || seat ? null : await orderForInvoice(inv.invoiceId).catch(() => null);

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
          {seat && <SeatNotice seat={seat} />}
          {order && <TicketNotice order={order} />}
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
          <PayByTransfer
            number={inv.number}
            token={t ?? ""}
            outstandingKobo={inv.outstandingKobo}
            accounts={inv.accounts}
            transfers={inv.transfers}
            autoOpen={open === "1" && seat?.status !== "expired" && seat?.status !== "cancelled" && order?.status !== "expired" && order?.status !== "cancelled"}
          />
          <a href={whatsappLink(`Hello ${inv.unitName}, I have a question about invoice ${inv.number}.`)} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">
            Questions? Message us on WhatsApp
          </a>
          <p className="mt-4 text-small text-grey-500">This private link works until {formatDate(inv.linkExpiresAt)}. Do not share it.</p>
        </div>
      </div>
    </main>
  );
}

function SeatNotice({ seat }: { seat: NonNullable<Awaited<ReturnType<typeof registrationForInvoice>>> }) {
  const what = `${seat.programmeTitle}, ${seat.cohortName}, starts ${formatDay(seat.startsOn)}`;
  const text: Record<string, string> = {
    held: seat.holdExpiresAt ? `Your seat is held until ${formatTime(seat.holdExpiresAt)}. Upload your receipt before then and it stays yours while we check.` : "Your seat is held.",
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

function TicketNotice({ order }: { order: NonNullable<Awaited<ReturnType<typeof orderForInvoice>>> }) {
  const what = `${order.tickets} ${order.tickets === 1 ? "ticket" : "tickets"} for ${order.eventName}, ${formatDate(order.startsAt)}`;
  const text: Record<string, string> = {
    reserved: order.expiresAt ? `Your tickets are held until ${formatTime(order.expiresAt)}. Upload your receipt before then and they stay yours while we check.` : "Your tickets are held.",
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
