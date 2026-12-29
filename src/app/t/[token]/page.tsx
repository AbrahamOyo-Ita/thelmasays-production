import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "@/components/ui/link";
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
import type { TicketStyle } from "@/lib/email-template";
import { eventWhen, formatDate, formatTime, startTimeAnnounced } from "@/lib/time";

// The token is the ticket. Never index it, never pass it on as a referrer.
export const metadata: Metadata = { title: "Your ticket", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const DEMO_TOKEN = "demo-ticket-0000000000";

/** D-077: the four ticket looks staff choose per event. They match the email ticket (src/lib/email-template.ts). */
const LOOK: Record<TicketStyle, { field: string; ink: string; soft: string; accent: string; chip: string; dark: boolean }> = {
  signature: { field: "bg-burgundy-900", ink: "text-white", soft: "text-pink-100", accent: "text-pink-300", chip: "border-pink-300/70", dark: true },
  blush: { field: "bg-pink-100", ink: "text-burgundy-900", soft: "text-burgundy-700", accent: "text-burgundy-700", chip: "border-burgundy-700/40", dark: false },
  midnight: { field: "bg-grey-950", ink: "text-white", soft: "text-grey-300", accent: "text-pink-300", chip: "border-pink-300/60", dark: true },
  porcelain: { field: "bg-porcelain border-b border-grey-200", ink: "text-grey-950", soft: "text-grey-700", accent: "text-burgundy-700", chip: "border-grey-300", dark: false },
};

const lagos = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "Africa/Lagos" }).format(d);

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
      venue: demoConference.venue, address: demoConference.address, startsAt: demoConference.startsAt, endsAt: demoConference.endsAt, slug: demoConference.slug,
      theme: demoConference.theme, style: "signature", host: "HerHaven" };
  }
  if (!t) notFound();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const qr = qrPath(`${origin}${ticketPath(token)}`);
  const live = t.status === "valid";
  const look = LOOK[t.style] ?? LOOK.signature;
  const label = { valid: null, used: `Checked in${t.usedAt ? ` at ${formatTime(t.usedAt)}` : ""}`, cancelled: "Cancelled", refunded: "Refunded", reserved: "Not paid yet" }[t.status];

  return (
    <main className="min-h-svh bg-porcelain py-8 print:bg-white">
      <div className="mx-auto max-w-md px-5">
        <Link href="/" aria-label="ThelmaSays home" className="inline-flex min-h-11 items-center print:hidden"><Wordmark /></Link>
        <article aria-labelledby="ticket-title" className="mt-6 overflow-hidden rounded-media bg-white shadow-[0_1px_2px_rgb(17_17_19/0.04),0_24px_60px_-24px_rgb(63_11_28/0.35)] print:shadow-none print:ring-1 print:ring-grey-300 [print-color-adjust:exact]">
          <div className={`${look.field} px-7 pt-7 pb-7`}>
            <div className="flex items-center justify-between gap-3">
              <p className={`text-small font-semibold ${look.soft}`}>{t.host}</p>
              <div className="flex items-center gap-2">
                {demo && <DemoLabel tone={look.dark ? "dark" : undefined} />}
                <span className={`rounded-full border ${look.chip} px-3 py-1 text-small font-semibold ${look.ink}`}>{t.ticketType}</span>
              </div>
            </div>
            <h1 id="ticket-title" className={`mt-5 font-display text-[2.25rem] leading-[1.02] tracking-[-0.02em] text-balance ${look.ink}`}>{t.event}</h1>
            {t.theme && <p className={`mt-2 font-serif text-xl italic ${look.accent}`}>{t.theme}</p>}
            <div className="mt-6 flex items-center gap-4">
              <div className={`w-16 shrink-0 rounded-tile border ${look.chip} py-2.5 text-center`}>
                <p className={`tabular font-display text-[2rem] leading-none ${look.ink}`}>{lagos(t.startsAt, { day: "numeric" })}</p>
                <p className={`mt-1 text-small font-semibold ${look.soft}`}>{lagos(t.startsAt, { month: "short" })}</p>
              </div>
              <div className="min-w-0">
                <p className={`font-semibold ${look.ink}`}>
                  {lagos(t.startsAt, { weekday: "long" })}{startTimeAnnounced(t.startsAt) ? `, ${formatTime(t.startsAt)}` : ", time to be announced"}
                </p>
                {(t.venue || t.address) && <p className={`text-small ${look.soft}`}>{[t.venue, t.address].filter(Boolean).join(", ")}</p>}
              </div>
            </div>
            <p className="sr-only">{eventWhen(t.startsAt, t.endsAt)}</p>
          </div>
          <div aria-hidden="true" className="relative h-0 border-t-2 border-dashed border-grey-200">
            <span className="absolute -top-3 -left-3 size-6 rounded-full bg-porcelain print:bg-white" />
            <span className="absolute -top-3 -right-3 size-6 rounded-full bg-porcelain print:bg-white" />
          </div>
          <div className="flex flex-col items-center px-7 pt-7 pb-8">
            <div className={`rounded-card bg-white p-2 ring-1 ring-grey-200 ${live ? "" : "opacity-25"}`}>
              <svg role="img" aria-label={`QR code for ${t.attendee}'s ticket`} viewBox={`-4 -4 ${qr.size + 8} ${qr.size + 8}`} className="size-60" shapeRendering="crispEdges">
                <rect x={-4} y={-4} width={qr.size + 8} height={qr.size + 8} fill="#FFFFFF" />
                <path d={qr.d} fill="#111113" />
              </svg>
            </div>
            {label && <StatusBadge status={t.status === "used" ? "info" : "danger"} className="mt-3">{label}</StatusBadge>}
            <dl className="mt-6 grid w-full grid-cols-2 gap-4 border-t border-grey-200 pt-5">
              <div><dt className="text-small text-grey-500">Attendee</dt><dd className="mt-0.5 font-semibold text-grey-950">{t.attendee}</dd></div>
              <div className="text-right"><dt className="text-small text-grey-500">Order</dt><dd className="tabular mt-0.5 font-semibold text-grey-950">{t.reference}</dd></div>
            </dl>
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
