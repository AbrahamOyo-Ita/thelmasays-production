import type { CSSProperties } from "react";
import Image from "@/components/ui/image";
import Link from "@/components/ui/link";
import { JsonLd } from "@/components/public/json-ld";
import { ShareButton } from "@/components/public/picnic/share-button";
import { Checkout } from "@/components/public/events/checkout";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { DemoLabel, SectionLabel } from "@/components/ui/labels";
import { picnic, picnicPreviewEvent } from "@/content/vision-board-picnic";
import { getPublicEvent, type PublicEvent } from "@/domain/evt/tickets";
import { getPaymentProvider } from "@/domain/fin/providers";
import { publicAccountsForEvent } from "@/domain/fin/bank-transfers";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { formatNaira } from "@/lib/money";
import { ld, pageMetadata } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { formatTime, startTimeAnnounced, TZ } from "@/lib/time";

export const metadata = pageMetadata({
  title: "Vision Board Picnic: register",
  description: "HerHaven Vision Board Picnic, Saturday 9 January 2027 at Finger Park, Calabar. Registration ₦15,000. Register here and pay by bank transfer.",
  path: picnic.path,
});
/** Served from cache and refreshed at most a minute later; checkout always re-checks stock on the server (D-067). */
export const revalidate = 60;

type Account = { bank: string; name: string; number: string };

async function load(): Promise<{ event: PublicEvent | null; accounts: Account[]; preview: boolean; unavailable: boolean }> {
  if (databaseConfigured()) {
    const [event, accounts] = await Promise.all([
      getPublicEvent(picnic.slug).catch(() => undefined),
      publicAccountsForEvent(picnic.slug).catch(() => [] as Account[]),
    ]);
    return { event: event ?? null, accounts: accounts.length ? accounts : [picnic.account], preview: false, unavailable: event === undefined };
  }
  if (demoAllowed()) return { event: picnicPreviewEvent, accounts: [picnic.account], preview: true, unavailable: false };
  return { event: null, accounts: [picnic.account], preview: false, unavailable: false };
}

const longDay = (d: Date) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(d);
/** 2310093425 reads as 231 009 3425, the way people say it on the phone. */
const spaced = (n: string) => n.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

/** EVT-010: the HerHaven Vision Board Picnic. Flyer, details, bank details to copy, and the standard ticket checkout (D-065). */
export default async function VisionBoardPicnicPage() {
  const online = getPaymentProvider() !== null;
  const { event, accounts, preview, unavailable } = await load();
  const startsAt = event?.startsAt ?? picnic.startsAt;
  const priceKobo = BigInt(event?.ticketTypes[0]?.priceKobo ?? picnic.priceKobo);
  const price = formatNaira(priceKobo);
  const plainNaira = (priceKobo / 100n).toString();
  const time = startTimeAnnounced(startsAt) ? formatTime(startsAt) : "Time to be announced";
  const notes = [
    { k: "When", v: longDay(startsAt).replace(/^(\w+) /, "$1, ") },
    { k: "Where", v: `${event?.venue || picnic.venue}, ${picnic.city}` },
    { k: "Registration", v: `${price} per person` },
  ];

  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "HerHaven", path: "/herhaven" }, { name: picnic.name, path: picnic.path }])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Event",
          name: `HerHaven ${picnic.name}`,
          startDate: startsAt.toISOString(),
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          eventStatus: "https://schema.org/EventScheduled",
          image: [absoluteUrl(picnic.flyer.src)],
          location: { "@type": "Place", name: picnic.venue, address: { "@type": "PostalAddress", addressLocality: picnic.city, addressCountry: "NG" } },
          offers: { "@type": "Offer", price: plainNaira, priceCurrency: "NGN", availability: "https://schema.org/InStock", url: absoluteUrl(picnic.path) },
          organizer: { "@type": "Organization", name: "ThelmaSays", url: absoluteUrl("/") },
        }}
      />

      {/* The flyer pinned on a picnic blanket: the page's one big moment. */}
      <section aria-labelledby="picnic-title" className="picnic-hero relative overflow-hidden">
        <div className="picnic-hero-grid container-x relative z-10 grid gap-10 pt-8 md:pt-14 lg:grid-cols-12 lg:items-center lg:gap-6 lg:pt-0">
          <div className="picnic-hero-copy lg:col-span-7">
            <Link href="/herhaven" className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-burgundy-700">
              <span aria-hidden="true" className="live-dot relative size-2 rounded-full bg-pink-500" />
              HerHaven presents
            </Link>
            <h1 id="picnic-title" className="picnic-title mt-3 text-grey-950">
              Vision Board <em className="serif-em picnic-em">Picnic.</em>
            </h1>
            <p className="picnic-lead mt-6 max-w-[36rem] text-lead text-grey-700">
              A day outdoors with the HerHaven community. Set your goals for 2027, then make a vision board you will want to look at every morning.
            </p>
            <ul className="picnic-notes mt-8 flex flex-wrap gap-3" aria-label="Event details">
              {notes.map((n, i) => (
                <li key={n.k} className="picnic-note" style={{ "--r": `${[-2.2, 1.6, -1][i]}deg`, "--n": i } as CSSProperties}>
                  <span className="block text-micro text-grey-500">{n.k}</span>
                  <span className="tabular block font-semibold text-grey-950">{n.v}</span>
                </li>
              ))}
            </ul>
            <div className="picnic-cta mt-9 flex flex-wrap items-center gap-3">
              <a href="#register" className={buttonClass("primary", "lg")}>
                Register for {price}
              </a>
              <a href={picnic.flyer.src} download="herhaven-vision-board-picnic.jpg" className="link-soft">
                Download the flyer
              </a>
            </div>
          </div>
          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <figure className="picnic-poster">
              <span aria-hidden="true" className="picnic-tape picnic-tape-l" />
              <span aria-hidden="true" className="picnic-tape picnic-tape-r" />
              <Image
                src={picnic.flyer.src}
                alt={picnic.flyer.alt}
                width={picnic.flyer.width}
                height={picnic.flyer.height}
                priority
                sizes="(min-width: 1024px) 28rem, 80vw"
                className="block h-auto w-full rounded-input"
              />
            </figure>
          </div>
        </div>
        <div aria-hidden="true" className="picnic-blanket" />
      </section>

      {/* Register, transfer, upload: the standard ticket flow (D-034, D-041), so finance confirms it like any other. */}
      <section id="register" aria-labelledby="register-title" className="container-x scroll-mt-24 py-[var(--section-y)]">
        <SectionLabel>Save your spot</SectionLabel>
        <h2 id="register-title" className="mt-6 max-w-[18ch] text-h1 text-grey-950">
          Three steps to <em className="serif-em">the blanket.</em>
        </h2>
        <div className="mt-12 grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <ol className="picnic-steps">
              <li>
                <h3 className="text-h3 text-grey-950">Register your spot</h3>
                <p className="mt-1 text-grey-700">Add the name for each ticket. We hold your spots for 10 minutes while you pay.</p>
              </li>
              <li>
                <h3 className="text-h3 text-grey-950">{online ? "Pay" : "Transfer"} {price} per person</h3>
                <p className="mt-1 text-grey-700">{online ? "Pay by card, USSD or bank transfer on the secure page that opens, or send it to the account below." : "Pay into the account below. Put your order reference in the transfer note so we can match it to you."}</p>
              </li>
              <li>
                <h3 className="text-h3 text-grey-950">{online ? "Get your ticket" : "Upload your receipt"}</h3>
                <p className="mt-1 text-grey-700">{online && "Paid online, it arrives by email straight away. Sent it to our account? Upload the receipt. "}{!online && "Your pay page takes a photo or PDF. "}Your spots stay yours while we check our bank, then your ticket arrives by email with its QR code.</p>
              </li>
            </ol>

            {accounts.map((a) => (
              <div key={a.number} className="picnic-card on-dark mt-10 rounded-media p-6 text-white md:p-8">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-small text-pink-100">Pay by bank transfer</span>
                  <span className="font-semibold">{a.bank}</span>
                </div>
                <p className="mt-8 text-small text-pink-100">Account number</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <span className="tabular text-[clamp(1.75rem,1.4rem+1.4vw,2.25rem)] font-medium tracking-[-0.02em]">{spaced(a.number)}</span>
                  <CopyButton tone="dark" value={a.number} label="account number" />
                </div>
                <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-small text-pink-100">Account name</p>
                    <p className="mt-1 font-semibold">{a.name}</p>
                  </div>
                  <CopyButton tone="dark" value={a.name} label="account name" />
                </div>
                <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-5">
                  <div>
                    <p className="text-small text-pink-100">Amount per person</p>
                    <p className="tabular mt-1 text-[1.375rem] font-semibold">{price}</p>
                  </div>
                  <CopyButton tone="dark" value={plainNaira} label="amount" />
                </div>
              </div>
            ))}
            <p className="mt-4 text-small text-grey-500">
              Register before you transfer. A transfer without a registration has no name to match, so your ticket takes longer.
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-media bg-white p-6 shadow-overlay ring-1 ring-grey-200 md:p-10 lg:sticky lg:top-28">
              {preview && (
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  <DemoLabel />
                  <span className="text-small text-grey-500">Preview: nothing is stored until the database is connected.</span>
                </div>
              )}
              {event && event.onSale && event.eventLeft > 0 ? (
                <Checkout eventId={event.id} eventName={`the ${picnic.name}`} types={event.ticketTypes} eventLeft={event.eventLeft} accessCode={null} demo={preview} online={online} />
              ) : event && event.onSale ? (
                <p className="text-grey-700">Every spot is taken. Spots held by others free up after 10 minutes if they do not pay, so check back shortly.</p>
              ) : event ? (
                <p className="text-grey-700">Registration for the picnic is closed.</p>
              ) : (
                <p className="text-grey-700">
                  {unavailable
                    ? "We could not load registration just now. Refresh in a minute."
                    : "Registration opens here shortly. Keep this page, or follow Thelma on Instagram to hear the moment it opens."}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="day-title" className="bg-porcelain py-[var(--section-y)]">
        <div className="container-x grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SectionLabel>The day</SectionLabel>
            <h2 id="day-title" className="mt-6 text-h2 text-grey-950">
              Bring a friend, <em className="serif-em">bring your goals.</em>
            </h2>
            <div className="mt-8 flex flex-wrap gap-3">
              <ShareButton title={`HerHaven ${picnic.name}`} path={picnic.path} />
            </div>
          </div>
          <dl className="grid gap-px overflow-hidden rounded-media bg-grey-200 md:grid-cols-2 lg:col-span-8">
            <div className="bg-white p-6 md:p-8">
              <dt className="text-small text-grey-500">Date</dt>
              <dd className="mt-2 text-h3 text-grey-950">{longDay(startsAt)}</dd>
            </div>
            <div className="bg-white p-6 md:p-8">
              <dt className="text-small text-grey-500">Time</dt>
              <dd className="mt-2 text-h3 text-grey-950">{time}</dd>
            </div>
            <div className="bg-white p-6 md:p-8">
              <dt className="text-small text-grey-500">Venue</dt>
              <dd className="mt-2 text-h3 text-grey-950">
                {event?.venue || picnic.venue}, {picnic.city}
                <a href={picnic.mapUrl} target="_blank" rel="noopener noreferrer" className="link-soft mt-2">
                  Open in Maps<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </dd>
            </div>
            <div className="bg-white p-6 md:p-8">
              <dt className="text-small text-grey-500">Registration</dt>
              <dd className="tabular mt-2 text-h3 text-grey-950">{price} per person</dd>
            </div>
            {event?.policies ? (
              <div className="bg-white p-6 md:col-span-2 md:p-8">
                <dt className="text-small text-grey-500">Ticket policy</dt>
                <dd className="mt-2 text-grey-700">
                  {event.policies}{" "}
                  <Link href="/policies/booking-and-refunds" className="inline-link">
                    Booking and refunds policy
                  </Link>
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </section>
    </>
  );
}
