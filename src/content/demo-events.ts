import type { PublicEvent } from "@/domain/evt/tickets";

/** Sprint 0 demo content (labelled on screen). Not a real event, date or price. */
const in60 = new Date(Date.now() + 60 * 86_400_000);
in60.setUTCHours(8, 0, 0, 0);
const end = new Date(in60.getTime() + 8 * 3_600_000);

export const demoConference: PublicEvent = {
  id: "00000000-0000-4000-8000-0000000e0001",
  slug: "herhaven-conference-demo",
  name: "HerHaven Conference",
  theme: "Build boldly",
  summary: "A day of talks, workshops and honest conversations for women building careers and businesses. Demo content: the real edition, date and prices will be announced.",
  venue: "Venue to be announced",
  address: "Calabar",
  startsAt: in60,
  endsAt: end,
  policies: "Demo content. The real ticket policy will be published with the event.",
  onSale: true,
  salesOpenAt: null,
  eventLeft: 120,
  ticketTypes: [
    { id: "00000000-0000-4000-8000-0000000e0011", name: "Standard", description: "Full day, lunch included", priceKobo: "2500000", left: 100, perOrderLimit: 5, onSale: true, codeOnly: false },
    { id: "00000000-0000-4000-8000-0000000e0012", name: "Student", description: "Bring your student ID", priceKobo: "1000000", left: 20, perOrderLimit: 1, onSale: true, codeOnly: false },
  ],
};
