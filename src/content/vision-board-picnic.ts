import type { PublicEvent } from "@/domain/evt/tickets";

/**
 * HerHaven Vision Board Picnic (EVT-010, D-065). Every fact here is from the owner's published flyer, so it is real
 * content, not demo. The live page reads the event and the account from the database (seeded by migration
 * 20261228000000); these values are the fallback before the database is connected and must match the flyer.
 */
export const picnic = {
  slug: "vision-board-picnic",
  path: "/herhaven/vision-board-picnic",
  name: "Vision Board Picnic",
  host: "HerHaven",
  /** 00:00 Lagos: the flyer gives the day, not the time (OPEN-QUESTIONS Q20). */
  startsAt: new Date("2027-01-09T00:00:00+01:00"),
  endsAt: new Date("2027-01-09T23:59:00+01:00"),
  dayLong: "Saturday, 9 January 2027",
  venue: "Finger Park",
  city: "Calabar",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=Finger+Park+Calabar",
  priceKobo: "1500000",
  flyer: {
    src: "/images/events/vision-board-picnic.jpg",
    width: 864,
    height: 1080,
    alt: "HerHaven Vision Board Picnic flyer: a picnic basket, cushions, a journal and photos on a pink gingham blanket in a park. Registration ₦15,000. Saturday 9 January 2027, Finger Park, Calabar. Pay to ThelmaSays Productions, Ecobank, account 2310093425.",
  },
  account: { bank: "Ecobank", name: "ThelmaSays Productions", number: "2310093425" },
} as const;

/** Preview only (no database, staging): lets the checkout be tried without storing anything. Labelled on screen. */
export const picnicPreviewEvent: PublicEvent = {
  id: "00000000-0000-4000-8000-0000000e0101",
  slug: picnic.slug,
  name: picnic.name,
  theme: "A HerHaven day outdoors",
  summary: "",
  venue: picnic.venue,
  address: picnic.city,
  startsAt: picnic.startsAt,
  endsAt: picnic.endsAt,
  policies: "",
  onSale: true,
  salesOpenAt: null,
  eventLeft: 100,
  ticketTypes: [
    { id: "00000000-0000-4000-8000-0000000e0111", name: "Registration", description: "One person, one name on the ticket", priceKobo: picnic.priceKobo, left: 100, perOrderLimit: 5, onSale: true, codeOnly: false },
  ],
};
