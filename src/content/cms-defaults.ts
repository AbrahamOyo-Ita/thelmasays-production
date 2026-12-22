import type { PageDocument, PageKey, SiteSettings } from "@/domain/cms/pages";
import { businesses, demoInsights, demoServiceAreas, demoStats, demoTestimonials, mediaPlaceholders, personalServices } from "./demo";

/**
 * D-026: default document per page, equal to the Sprint 0 copy. The site renders these when nothing is
 * published or no database is connected. Demo items keep their Demo content label.
 */

const none = { label: "", href: "" };

export const defaultPages: Record<PageKey, PageDocument> = {
  home: {
    blocks: [
      {
        id: "hero",
        type: "hero",
        eyebrow: "Thelma Benson",
        lines: ["When Thelma", "says it, it gets *done.*"],
        intro: "Entrepreneur, speaker and host. Book her for your stage, trust her teams with your space, or join the women she is raising up.",
        primary: { label: "Work with Thelma", href: "/work-with-thelma" },
        secondary: { label: "Explore businesses", href: "#businesses" },
        portrait: "builtin:hero-portrait",
      },
      { id: "proof", type: "proof_strip", heading: "As seen and heard on", items: [...mediaPlaceholders], demo: true },
      {
        id: "businesses",
        type: "businesses",
        label: "Businesses",
        title: "One standard, *many* doors.",
        intro: "Each business runs on its own, with Thelma's eye on every detail. Pick the door that fits what you need today.",
        items: businesses.map((b) => ({ name: b.name, kind: b.kind, line: b.line, cta: b.cta, tint: b.tint, image: null })),
      },
      {
        id: "work",
        type: "featured_work",
        label: "Featured work",
        title: "Rooms she has *held.*",
        // Only the real broadcast (owner decision, commit 9a29cbc). Thelma adds more items from the admin.
        demo: false,
        items: [{ title: "Friday Turnup", meta: "Broadcast · Unical Radio International", media: "builtin:friday-turnup", tint: "burgundy" }],
      },
      {
        id: "upcoming",
        type: "upcoming",
        eyebrow: "Next up",
        title: "HerHaven Mentorship: *next intake*",
        body: "Dates are being set now. Leave your email and you will hear first.",
        cta: { label: "Get intake updates", href: "/herhaven" },
        demo: true,
      },
      {
        id: "stats",
        type: "stats",
        label: "In numbers",
        title: "Quiet work, *loud* results.",
        demo: true,
        items: demoStats.map((s) => ({ value: s.value, suffix: s.suffix, label: s.label, isDemo: !s.real })),
      },
      {
        id: "voices",
        type: "testimonials",
        label: "Kind words",
        title: "In their *words.*",
        demo: true,
        items: demoTestimonials.map((t) => ({ quote: t.quote, name: t.who, role: t.role, consent: false })),
      },
      {
        id: "insights",
        type: "insights",
        label: "Insights",
        title: "Notes from *the work.*",
        demo: true,
        items: demoInsights.map((a) => ({ title: a.title, tag: a.tag, read: a.read, link: { label: "Read", href: "/insights" }, image: null })),
        newsletterTitle: "Letters from *Thelma*",
        newsletterBody: "One useful email a month. No noise. Leave any time.",
      },
    ],
  },
  about: {
    blocks: [
      { id: "hero", type: "page_hero", label: "About", title: "The woman behind *the word.*", intro: "", cta: none },
      {
        id: "bio",
        type: "bio",
        portrait: "builtin:about-1",
        lead: "Thelma Benson builds businesses that look after people: the client who books a clean, the organiser who books a host, the woman who joins HerHaven looking for a way forward.",
        body: "This biography is a draft for Thelma's review. Her approved short and long bios will replace it before launch.",
        primary: { label: "Work with Thelma", href: "/work-with-thelma" },
        secondary: { label: "Request the press kit", href: "/contact?need=press" },
      },
      {
        id: "values",
        type: "values",
        label: "What she stands for",
        title: "Three *promises.*",
        items: [
          { title: "Standards", body: "The small details are the work. Guests notice them, even when they cannot name them." },
          { title: "Warmth", body: "People remember how you made them feel. Every room, every client, every candidate." },
          { title: "Follow-through", body: "If Thelma says it, it gets done. That promise is the brand." },
        ],
      },
      {
        id: "career",
        type: "timeline",
        label: "Career",
        title: "The *path* so far",
        demo: true,
        items: ["First business", "First stage", "HerHaven begins", "Today"].map((t) => ({ year: "Year", title: t, body: "Milestone details to come from Thelma." })),
      },
      { id: "stage", type: "wide_image", media: "builtin:about-2", ratio: "16/9", caption: "", tint: "burgundy" },
    ],
  },
  "work-with-thelma": {
    blocks: [
      {
        id: "hero",
        type: "page_hero",
        label: "Work with Thelma",
        title: "Bring Thelma *into the room.*",
        intro: "Four ways to work with her directly. Every engagement starts with a short request, then a clear quote. No back and forth in the DMs.",
        cta: none,
      },
      {
        id: "services",
        type: "personal_services",
        items: personalServices.map((s) => ({ anchor: s.id, name: s.name, promise: s.promise, points: [...s.points], cta: { label: s.cta, href: `/contact?need=${s.id}` }, tint: s.tint, media: null })),
      },
    ],
  },
  services: {
    blocks: [
      { id: "hero", type: "page_hero", label: "Services", title: "Done *properly.* Every time.", intro: "Services for homes, offices and employers. Each one starts with a short request and a clear quote.", cta: none },
      {
        id: "cards",
        type: "service_cards",
        items: [
          { name: "Crystal Clean", line: "Residential, deep, office and post-construction cleaning in Calabar.", cta: { label: "Request cleaning", href: "/services/crystal-clean" }, tint: "pink", image: null },
          { name: "Recruitment for employers", line: "Vetted candidates, shared privately, for roles you need filled.", cta: { label: "Hire talent", href: "/contact?need=hire" }, tint: "burgundy", image: null },
          { name: "Training", line: "Cohort-based programmes with attendance and verifiable certificates.", cta: { label: "Ask about cohorts", href: "/contact?need=training" }, tint: "porcelain", image: null },
        ],
      },
    ],
  },
  "crystal-clean": {
    blocks: [
      {
        id: "hero",
        type: "page_hero",
        label: "Crystal Clean",
        title: "Walk in. *Breathe out.*",
        intro: "Cleaning for homes, offices and freshly built spaces in Calabar, held to Thelma's standard.",
        cta: { label: "Request a clean", href: "/services/crystal-clean/request" },
      },
      { id: "types", type: "clean_types", label: "What we clean", title: "Four kinds of *clean.*", cardCta: "Request a quote" },
      {
        id: "how",
        type: "steps",
        label: "How it works",
        title: "No DMs. *No guessing.*",
        items: [
          { title: "Request", body: "Tell us the space and the day. Two minutes, from your phone." },
          { title: "Quote", body: "A manager sends a clear quote. Accept it on your status page." },
          { title: "Confirm", body: "Pay the deposit by bank transfer or card. Your booking is confirmed." },
          { title: "Shine", body: "Our team arrives in your time window and finishes with photos." },
        ],
      },
      {
        id: "areas",
        type: "areas_band",
        eyebrow: "Where we work",
        title: "Across Calabar, and asking beyond.",
        areas: [...demoServiceAreas],
        body: "Outside these areas? Request anyway and we will confirm in your quote.",
        cta: { label: "Request a clean", href: "/services/crystal-clean/request" },
      },
    ],
  },
  contact: {
    blocks: [
      { id: "hero", type: "page_hero", label: "Get in touch", title: "What do you need *help with?*", intro: "Choose one. We will take you to the right form, so your request reaches the right person first time.", cta: none },
      {
        id: "routes",
        type: "contact_routes",
        items: [
          { link: { label: "Book Thelma to speak or host", href: "/work-with-thelma#speaking" } },
          { link: { label: "Get a space cleaned", href: "/services/crystal-clean/request" } },
          { link: { label: "Book a coaching session", href: "/work-with-thelma#coaching" } },
          { link: { label: "Produce an event or content", href: "/work-with-thelma#productions" } },
          { link: { label: "Hire staff for my business", href: "/services" } },
          { link: { label: "Join HerHaven", href: "/herhaven" } },
        ],
      },
    ],
  },
  herhaven: {
    blocks: [
      {
        id: "soon",
        type: "coming_soon",
        label: "HerHaven",
        title: "A haven for women *who build.*",
        intro: "Mentorship, leadership and membership programmes, plus the annual HerHaven Conference.",
        when: "Programmes open in Release 3.",
        cta: { label: "Get in touch", href: "/contact" },
      },
    ],
  },
  jobs: {
    blocks: [
      {
        id: "soon",
        type: "coming_soon",
        label: "Jobs",
        title: "Your next role, *fairly found.*",
        intro: "Vacancies from employers we have vetted. Apply once from your phone and follow every step.",
        when: "Vacancies open in Release 2.",
        cta: { label: "Get in touch", href: "/contact" },
      },
    ],
  },
  insights: {
    blocks: [
      {
        id: "soon",
        type: "coming_soon",
        label: "Insights",
        title: "Notes from *the work.*",
        intro: "Practical articles on events, hiring, leadership and business, written from experience.",
        when: "First articles publish with the CMS in Week 2.",
        cta: { label: "Get in touch", href: "/contact" },
      },
    ],
  },
};

export const defaultSettings: SiteSettings = {
  bannerOn: false,
  bannerText: "",
  bannerLink: none,
  bannerStarts: "",
  bannerEnds: "",
  signoff: "Let's build something *together.*",
  signoffCta: { label: "Start a conversation", href: "/contact" },
  footerLine: "One home for Thelma Benson's businesses, her stage and her community.",
  contacts: businesses.slice(0, 4).map((b) => ({ name: b.name, value: "Coming soon" })),
  social: [],
  whatsapp: "",
  place: "Calabar, Nigeria",
};

/** Code defaults for SEO, matching the Sprint 0 metadata. */
export const defaultSeo: Record<PageKey, { title?: string; description: string; noindex?: boolean }> = {
  home: { description: "Thelma Benson: entrepreneur, speaker and host in Calabar, Nigeria. Book her for your event, hire her teams or join HerHaven." },
  about: { title: "About Thelma Benson", description: "Meet Thelma Benson: entrepreneur, speaker and host from Calabar, Nigeria, and the founder behind the ThelmaSays businesses." },
  "work-with-thelma": { title: "Work with Thelma", description: "Book Thelma Benson as a keynote speaker, event host or coach, or commission ThelmaSays Productions. Request a quote today." },
  services: { title: "Services", description: "Crystal Clean cleaning in Calabar, recruitment for employers and practical training cohorts, all run to Thelma Benson's standard." },
  "crystal-clean": { title: "Crystal Clean: cleaning services in Calabar", description: "Home, deep, office and post-construction cleaning in Calabar. Request in two minutes, get a clear quote, pay a deposit safely." },
  contact: { title: "Get in touch", description: "Tell us what you need help with and we will route you to the right ThelmaSays team: events, cleaning, hiring, coaching or HerHaven." },
  herhaven: { title: "HerHaven", description: "HerHaven: mentorship, leadership and membership programmes for women, led by Thelma Benson.", noindex: true },
  jobs: { title: "Jobs", description: "Open roles placed by the ThelmaSays Recruitment Academy. Apply once, track your status, keep your data private.", noindex: true },
  insights: { title: "Insights", description: "Articles and resources from Thelma Benson on events, hiring, leadership and running a business in Nigeria.", noindex: true },
};
