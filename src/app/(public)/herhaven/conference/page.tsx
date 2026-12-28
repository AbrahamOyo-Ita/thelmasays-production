import Link from "next/link";
import { EventView } from "@/components/public/events/event-view";
import { PageHero } from "@/components/public/page-hero";
import { demoConference } from "@/content/demo-events";
import { getPublicVendorInfo } from "@/domain/evt/vendors";
import { getPublicEvent, listPublicEvents } from "@/domain/evt/tickets";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "HerHaven Conference: tickets",
  description: "The annual HerHaven Conference. Dates, venue and tickets for the next edition.",
  path: "/herhaven/conference",
});
export const dynamic = "force-dynamic";

/** A stable link that always shows the next edition (EVT-001). Share this one; it never goes stale. */
export default async function ConferencePage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = (await searchParams).code?.slice(0, 64) || null;
  let event = null;
  let demo = false;
  if (databaseConfigured()) {
    // The HerHaven events business also runs other days (the picnic, D-065); only slugs naming the conference are editions.
    const next = (await listPublicEvents().catch(() => [])).find((e) => e.unitSlug === "conference" && e.slug.includes("conference"));
    event = next ? await getPublicEvent(next.slug, code).catch(() => null) : null;
  } else if (demoAllowed()) {
    event = demoConference;
    demo = true;
  }
  if (event) {
    const vendorsOpen = demo || Boolean((await getPublicVendorInfo(event.slug).catch(() => null))?.open);
    return <EventView event={event} accessCode={code} demo={demo} eyebrow="HerHaven Conference" vendorsOpen={vendorsOpen} />;
  }
  return (
    <>
      <PageHero index="04" label="HerHaven Conference" title={["The next edition ", { em: "is on its way." }]}
        intro="Dates, speakers and tickets are announced here first. Follow Thelma on Instagram to hear the moment tickets open."
        cuesTitle="Announced here first"
        cues={[
          { title: "Dates and venue", line: "The day and the room, as soon as they are set." },
          { title: "Speakers", line: "The women taking the stage this year." },
          { title: "Tickets", line: "Free and paid entries, with a name on every ticket." },
        ]}
      />
      <section className="container-x pb-[var(--section-y)]">
        <Link href="/herhaven" className="inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">See open HerHaven programmes</Link>
      </section>
    </>
  );
}
