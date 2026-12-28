import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EventView } from "@/components/public/events/event-view";
import { demoConference } from "@/content/demo-events";
import { picnic } from "@/content/vision-board-picnic";
import { getPublicVendorInfo } from "@/domain/evt/vendors";
import { getPublicEvent } from "@/domain/evt/tickets";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

async function load(slug: string, code: string | null) {
  if (databaseConfigured()) return { event: await getPublicEvent(slug, code).catch(() => null), demo: false };
  if (demoAllowed() && slug === demoConference.slug) return { event: demoConference, demo: true };
  return { event: null, demo: false };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { event } = await load(slug, null);
  if (!event) return { title: "Event not found", robots: { index: false } };
  // Staff write the summary; clip it to the SEO limit at a word boundary instead of failing the page.
  const text = event.summary || `Tickets for ${event.name}.`;
  const description = text.length < 160 ? text : `${text.slice(0, 150).replace(/\s+\S*$/, "")}...`;
  return pageMetadata({ title: `${event.name}: tickets`, description, path: `/events/${event.slug}` });
}

/** EVT-001..004 public event page and checkout. */
export default async function EventPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ code?: string }> }) {
  const { slug } = await params;
  // The picnic has its own designed page (D-065); one address for sharing.
  if (slug === picnic.slug) permanentRedirect(picnic.path);
  const code = (await searchParams).code?.slice(0, 64) || null;
  const { event, demo } = await load(slug, code);
  if (!event) notFound();
  const vendorsOpen = demo || Boolean((await getPublicVendorInfo(event.slug).catch(() => null))?.open);
  return <EventView event={event} accessCode={code} demo={demo} eyebrow="Event tickets" vendorsOpen={vendorsOpen} />;
}
