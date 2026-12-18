/**
 * Sprint 0 showcase content.
 * Anything numeric, any testimonial, record or price here is DEMO and must render with <DemoLabel />.
 * Copy for units is draft positioning for Thelma's review (OPEN-QUESTIONS Q5), with no invented claims.
 */

export type Tint = "pink" | "burgundy" | "porcelain" | "blush" | "wine" | "rose";

export const businesses: {
  slug: string;
  name: string;
  kind: string;
  line: string;
  cta: { label: string; href: string };
  tint: Tint;
}[] = [
  {
    slug: "crystal-clean",
    name: "Crystal Clean",
    kind: "Cleaning",
    line: "Homes, offices and post-construction spaces, cleaned to a standard you can feel the moment you walk in.",
    cta: { label: "Request a clean", href: "/services/crystal-clean" },
    tint: "pink",
  },
  {
    slug: "recruitment",
    name: "Recruitment Academy",
    kind: "Talent",
    line: "Vetted candidates for employers who are done with guesswork, and a fair, private process for every applicant.",
    cta: { label: "Hire talent", href: "/services" },
    tint: "burgundy",
  },
  {
    slug: "training",
    name: "Training",
    kind: "Skills",
    line: "Practical cohorts that leave you able to do the work on Monday morning, with a certificate that can be verified.",
    cta: { label: "See cohorts", href: "/services" },
    tint: "porcelain",
  },
  {
    slug: "herhaven",
    name: "HerHaven",
    kind: "Community",
    line: "Mentorship, leadership and membership programmes for women who are building something of their own.",
    cta: { label: "Join HerHaven", href: "/herhaven" },
    tint: "blush",
  },
  {
    slug: "conference",
    name: "HerHaven Conference",
    kind: "Events",
    line: "One day each year when the room is full of women who make things happen. Tickets open when the date is set.",
    cta: { label: "Get updates", href: "/herhaven" },
    tint: "wine",
  },
  {
    slug: "productions",
    name: "ThelmaSays Productions",
    kind: "Productions",
    line: "Events, content and campaigns produced with the same eye for detail Thelma brings to her own stage.",
    cta: { label: "Share a brief", href: "/work-with-thelma#productions" },
    tint: "rose",
  },
];

export const personalServices: {
  id: string;
  index: string;
  name: string;
  promise: string;
  points: string[];
  cta: string;
  tint: Tint;
}[] = [
  {
    id: "speaking",
    index: "01",
    name: "Speaking",
    promise: "Keynotes and talks that leave a room ready to act, not just inspired.",
    points: ["Conferences, corporate events and campuses", "Topics shaped around your audience", "In person across Nigeria, or virtual"],
    cta: "Request Thelma to speak",
    tint: "burgundy",
  },
  {
    id: "compere",
    index: "02",
    name: "Compere",
    promise: "A host who holds the room, keeps time and makes your guests feel looked after.",
    points: ["Weddings, launches, galas and award nights", "Run sheet review before the day", "Calm, warm and precise on the mic"],
    cta: "Check Thelma's date",
    tint: "pink",
  },
  {
    id: "coaching",
    index: "03",
    name: "Coaching",
    promise: "One-to-one sessions for founders and professionals who want clarity and a plan they will follow.",
    points: ["Business and career coaching", "Virtual or in person", "Private notes, kept private"],
    cta: "Book a session",
    tint: "porcelain",
  },
  {
    id: "productions",
    index: "04",
    name: "Productions",
    promise: "From brief to final cut: events, shows and brand content made with care.",
    points: ["Event production and creative direction", "Content and campaign production", "Milestone billing, clear deliverables"],
    cta: "Share your brief",
    tint: "wine",
  },
];

export const mediaPlaceholders = ["Media name", "Broadcaster", "Publication", "Podcast", "Conference", "Magazine", "Radio station", "Partner brand"];

export const demoStats = [
  { value: 9, suffix: "", label: "Businesses under one standard", real: true },
  { value: 1240, suffix: "+", label: "Homes and offices cleaned", real: false },
  { value: 86, suffix: "", label: "Events hosted", real: false },
  { value: 320, suffix: "+", label: "Women mentored", real: false },
];

export const demoTestimonials = [
  { quote: "Our office looked new on Monday morning. The team arrived on time and left nothing behind but the shine.", who: "Demo client", role: "Office manager, Calabar" },
  { quote: "She held a room of four hundred people for five hours and somehow made every guest feel personally welcomed.", who: "Demo client", role: "Event organiser, Lagos" },
  { quote: "Three sessions in and I had the plan I had been circling for two years. Clear, kind and very direct.", who: "Demo client", role: "Founder, Abuja" },
];

export const demoWork = [
  { title: "Annual leadership summit", meta: "Compere · Demo item", tint: "burgundy" as Tint },
  { title: "Brand launch evening", meta: "Productions · Demo item", tint: "pink" as Tint },
  { title: "Women in business keynote", meta: "Speaking · Demo item", tint: "blush" as Tint },
];

export const demoInsights = [
  { title: "How to brief a host so your event runs on time", tag: "Events", read: "5 min read" },
  { title: "The hiring checklist we give every employer", tag: "Recruitment", read: "7 min read" },
  { title: "What a deep clean actually covers", tag: "Crystal Clean", read: "4 min read" },
];

/** CLN-003 demo service areas. Real list comes from config once Thelma confirms D4. */
export const demoServiceAreas = ["Calabar Municipal", "Calabar South", "Akpabuyo", "Odukpani"];
