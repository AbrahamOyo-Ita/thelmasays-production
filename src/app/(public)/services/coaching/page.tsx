import { CoachingBookingForm } from "@/components/public/coaching-booking-form";
import { listCoachingSessionTypes } from "@/domain/ops/coaching";
import { databaseConfigured } from "@/lib/db/server";
import { pageMetadata } from "@/lib/seo";
import { DemoLabel } from "@/components/ui/labels";

export const metadata = pageMetadata({ title: "Coaching sessions", description: "Choose a coaching session and an open time with Thelma.",
  path: "/services/coaching" });
/** Served from cache and refreshed at most a minute later; checkout always re-checks stock on the server (D-067). */
export const revalidate = 60;

export default async function CoachingPage() {
  const live = databaseConfigured();
  const types = live ? await listCoachingSessionTypes() : [];
  return <section className="pt-8 pb-[var(--section-y)] md:pt-16">
    <div className="container-x">
      <div className="mx-auto mb-12 max-w-2xl">
        <p className="eyebrow text-burgundy-700">Coaching</p>
        <h1 className="mt-4 text-h1">Book a coaching session</h1>
        <p className="mt-4 text-grey-700">Choose a session, find an open time and confirm your booking.</p>
        {!live && <DemoLabel className="mt-4" />}
      </div>
      <div className="mx-auto max-w-3xl"><CoachingBookingForm types={types} /></div>
    </div>
  </section>;
}
