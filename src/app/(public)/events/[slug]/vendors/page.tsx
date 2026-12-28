import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { VendorForm } from "@/components/public/events/vendor-form";
import { DemoLabel } from "@/components/ui/labels";
import { demoConference } from "@/content/demo-events";
import { getPublicVendorInfo, type PublicVendorInfo } from "@/domain/evt/vendors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { formatNaira } from "@/lib/money";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Sell at the event", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

/** EVT-201: vendor applications for one event. */
export default async function VendorsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let info: PublicVendorInfo | null = null;
  let demo = false;
  if (databaseConfigured()) info = await getPublicVendorInfo(slug).catch(() => null);
  else if (demoAllowed() && slug === demoConference.slug) {
    info = { eventId: demoConference.id, name: demoConference.name, slug, startsAt: demoConference.startsAt, venue: demoConference.venue, open: true, spacesFree: 12, fromKobo: null };
    demo = true;
  }
  if (!info) notFound();
  const back = `/events/${info.slug}`;

  return (
    <section aria-labelledby="vendor-title" className="container-x pt-10 pb-[var(--section-y)] md:pt-20">
      <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="text-small"><Link href={back} className="text-grey-500 hover:text-burgundy-700">{info.name}</Link></p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <p className="eyebrow text-grey-500">Vendors · {formatDate(info.startsAt)}</p>
            {demo && <DemoLabel />}
          </div>
          <h1 id="vendor-title" className="mt-3 font-display text-[2.5rem] leading-[1.05] tracking-[-0.02em] md:text-[3.25rem]">
            Sell at <em className="serif-em text-burgundy-700">{info.name}</em>
          </h1>
          <ol className="mt-6 flex flex-col gap-3 border-t hairline pt-6 text-small text-grey-700">
            <li><strong className="text-grey-950">1. Apply.</strong> Tell us what you sell. It takes about five minutes.</li>
            <li><strong className="text-grey-950">2. We review.</strong> A person reads every application.</li>
            <li><strong className="text-grey-950">3. Pay to hold your space.</strong> Approved vendors get a pay link that works for 72 hours. Unpaid spaces go to the next vendor.</li>
          </ol>
          {info.open && (
            <p className="mt-6 text-small font-semibold">
              {info.spacesFree === 0 ? "All spaces are offered. Apply and we will contact you if one frees up." : `${info.spacesFree} ${info.spacesFree === 1 ? "space" : "spaces"} free`}
              {info.fromKobo && info.fromKobo !== "0" ? `, from ${formatNaira(BigInt(info.fromKobo))}` : ""}
            </p>
          )}
        </div>
        {info.open ? (
          <VendorForm eventId={info.eventId} eventName={info.name} backHref={back} />
        ) : (
          <p className="self-start rounded-media bg-porcelain p-8 text-grey-700">Vendor applications for this event are closed.</p>
        )}
      </div>
    </section>
  );
}
