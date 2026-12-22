import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TransferForm } from "@/components/public/events/transfer-form";
import { PrintButton } from "@/components/public/verify/print-button";
import { Wordmark } from "@/components/public/wordmark";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { demoConference } from "@/content/demo-events";
import { ticketByToken, ticketPath, type TicketView } from "@/domain/evt/tickets";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { qrPath } from "@/lib/qr";
import { formatDate, formatTime } from "@/lib/time";

// The token is the ticket. Never index it, never pass it on as a referrer.
export const metadata: Metadata = { title: "Your ticket", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const DEMO_TOKEN = "demo-ticket-0000000000";

/** EVT-009: transfers close 48 hours before the start. Null once closed. */
function transferUntil(startsAt: Date): string | null {
  const until = new Date(startsAt.getTime() - 48 * 3_600_000);
  return until > new Date() ? `${formatDate(until)}, ${formatTime(until)}` : null;
}

/** EVT-005: the ticket. The QR carries this page's address; the door scanner reads the token from it. */
export default async function TicketPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let t: TicketView | null = null;
  let demo = false;
  if (databaseConfigured()) t = await ticketByToken(token).catch(() => null);
  else if (demoAllowed() && token === DEMO_TOKEN) {
    demo = true;
    t = { reference: "TK-DEMO1", status: "valid", usedAt: null, attendee: "Demo Attendee", ticketType: "Free entry", event: demoConference.name,
      venue: demoConference.venue, address: demoConference.address, startsAt: demoConference.startsAt, endsAt: demoConference.endsAt, slug: demoConference.slug };
  }
  if (!t) notFound();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const qr = qrPath(`${origin}${ticketPath(token)}`);
  const live = t.status === "valid";
  const label = { valid: null, used: `Checked in${t.usedAt ? ` at ${formatTime(t.usedAt)}` : ""}`, cancelled: "Cancelled", refunded: "Refunded", reserved: "Not paid yet" }[t.status];

  return (
    <main className="min-h-svh bg-porcelain py-8 print:bg-white">
      <div className="mx-auto max-w-md px-5">
        <Link href="/" aria-label="ThelmaSays home" className="inline-flex min-h-11 items-center print:hidden"><Wordmark /></Link>
        <article aria-labelledby="ticket-title" className="mt-6 overflow-hidden rounded-media bg-white shadow-[0_1px_2px_rgb(17_17_19/0.04),0_12px_40px_-12px_rgb(63_11_28/0.18)] print:shadow-none print:ring-1 print:ring-grey-300">
          <div className="bg-burgundy-900 px-7 pt-7 pb-6 text-white">
            <div className="flex items-center justify-between gap-3">
              <p className="eyebrow text-pink-100">{t.ticketType}</p>
              {demo && <DemoLabel tone="dark" />}
            </div>
            <h1 id="ticket-title" className="mt-3 font-display text-[2rem] leading-[1.05] tracking-[-0.02em]">{t.event}</h1>
            <p className="mt-3 text-pink-100">{formatDate(t.startsAt)}, {formatTime(t.startsAt)}</p>
            {(t.venue || t.address) && <p className="text-pink-100">{[t.venue, t.address].filter(Boolean).join(", ")}</p>}
          </div>
          <div aria-hidden="true" className="relative h-0 border-t-2 border-dashed border-grey-200">
            <span className="absolute -top-3 -left-3 size-6 rounded-full bg-porcelain print:bg-white" />
            <span className="absolute -top-3 -right-3 size-6 rounded-full bg-porcelain print:bg-white" />
          </div>
          <div className="flex flex-col items-center px-7 pt-7 pb-8">
            <div className={live ? "" : "opacity-25"}>
              <svg role="img" aria-label={`QR code for ${t.attendee}'s ticket`} viewBox={`-4 -4 ${qr.size + 8} ${qr.size + 8}`} className="size-64" shapeRendering="crispEdges">
                <rect x={-4} y={-4} width={qr.size + 8} height={qr.size + 8} fill="#FFFFFF" />
                <path d={qr.d} fill="#111113" />
              </svg>
            </div>
            {label && <StatusBadge status={t.status === "used" ? "info" : "danger"} className="mt-3">{label}</StatusBadge>}
            <p className="mt-5 text-lg font-semibold">{t.attendee}</p>
            <p className="tabular text-small text-grey-500">Order {t.reference}</p>
            <p className="mt-5 text-center text-small text-grey-500">Show this code at the door. It works once. Turn your screen brightness up.</p>
          </div>
        </article>
        <div className="mt-5 flex justify-center print:hidden"><PrintButton /></div>
        {live && !demo && transferUntil(t.startsAt) && (
          <div className="mt-6 print:hidden"><TransferForm token={token} until={transferUntil(t.startsAt)!} /></div>
        )}
      </div>
    </main>
  );
}
