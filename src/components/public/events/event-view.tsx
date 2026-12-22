import Link from "next/link";
import { Checkout } from "@/components/public/events/checkout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { DemoLabel } from "@/components/ui/labels";
import type { PublicEvent } from "@/domain/evt/tickets";
import { formatDate, formatTime } from "@/lib/time";

const sameDay = (a: Date, b: Date) => formatDate(a) === formatDate(b);

/** The public event page body: what, when, where, policies, then tickets. Shared by /events/[slug] and /herhaven/conference. */
export function EventView({ event: e, accessCode, demo, eyebrow, vendorsOpen = false }: { event: PublicEvent; accessCode: string | null; demo: boolean; eyebrow: string; vendorsOpen?: boolean }) {
  const when = sameDay(e.startsAt, e.endsAt)
    ? `${formatDate(e.startsAt)}, ${formatTime(e.startsAt)} to ${formatTime(e.endsAt)}`
    : `${formatDate(e.startsAt)} to ${formatDate(e.endsAt)}`;
  const opensLater = !e.onSale && e.salesOpenAt && e.salesOpenAt > new Date();
  return (
    <section aria-labelledby="event-title" className="container-x pt-10 pb-[var(--section-y)] md:pt-20">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="flex flex-wrap items-center gap-3">
            <p className="eyebrow text-grey-500">{eyebrow}</p>
            {demo && <DemoLabel />}
          </div>
          <h1 id="event-title" className="mt-4 font-display text-[2.75rem] leading-[1.02] tracking-[-0.025em] md:text-[4rem]">
            {e.name}
            {e.theme && <em className="serif-em mt-2 block text-[0.55em] leading-tight text-burgundy-700">{e.theme}</em>}
          </h1>
          {e.summary && <p className="mt-5 text-lg text-grey-700">{e.summary}</p>}
          <dl className="mt-8 grid gap-5 border-t hairline pt-6 sm:grid-cols-2">
            <div><dt className="text-small text-grey-500">When</dt><dd className="mt-1 font-semibold">{when}</dd></div>
            {(e.venue || e.address) && <div><dt className="text-small text-grey-500">Where</dt><dd className="mt-1 font-semibold">{[e.venue, e.address].filter(Boolean).join(", ")}</dd></div>}
          </dl>
          {vendorsOpen && (
            <Link href={`/events/${e.slug}/vendors`} className="mt-6 flex min-h-14 items-center justify-between gap-3 rounded-card bg-white px-5 py-3 ring-1 ring-grey-200 hover:ring-burgundy-700">
              <span><span className="block font-semibold">Sell at this event</span><span className="block text-small text-grey-500">Vendor spaces are open for applications.</span></span>
              <span aria-hidden="true" className="text-burgundy-700">→</span>
            </Link>
          )}
          {e.policies && (
            <details className="mt-6 rounded-card bg-porcelain p-5">
              <summary className="cursor-pointer list-none font-semibold">Ticket policy</summary>
              <p className="mt-3 whitespace-pre-line text-small text-grey-700">{e.policies}</p>
            </details>
          )}
        </div>
        <div>
          {opensLater ? (
            <p className="rounded-media bg-porcelain p-8 text-grey-700">Tickets go on sale {formatDate(e.salesOpenAt!)} at {formatTime(e.salesOpenAt!)}.</p>
          ) : !e.onSale ? (
            <p className="rounded-media bg-porcelain p-8 text-grey-700">Ticket sales for this event are closed.</p>
          ) : e.eventLeft === 0 ? (
            <p className="rounded-media bg-porcelain p-8 text-grey-700">Sold out. Tickets held by others free up after 10 minutes if they do not pay, so check back shortly.</p>
          ) : (
            <Checkout eventId={e.id} eventName={e.name} types={e.ticketTypes} eventLeft={e.eventLeft} accessCode={accessCode} demo={demo} />
          )}
          {e.onSale && !accessCode && (
            <details className="mt-8">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">Have a sponsor or speaker code?</summary>
              <form method="get" className="mt-3 flex flex-wrap items-end gap-2">
                <Field id="code" label="Access code" className="min-w-0 flex-1">
                  <Input id="code" name="code" autoComplete="off" maxLength={64} />
                </Field>
                <Button type="submit" variant="secondary">Unlock tickets</Button>
              </form>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
