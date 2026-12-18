import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PayByTransfer } from "@/components/pay/pay-by-transfer";
import { Wordmark } from "@/components/public/wordmark";
import { DemoLabel, StatusBadge, type Status } from "@/components/ui/labels";
import { getGuestInvoice, type GuestInvoice } from "@/domain/fin/bank-transfers";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { formatNaira } from "@/lib/money";
import { whatsappLink } from "@/lib/site";
import { formatDate } from "@/lib/time";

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
export default async function PayPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ t?: string }> }) {
  const { number: raw } = await params;
  const { t } = await searchParams;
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
