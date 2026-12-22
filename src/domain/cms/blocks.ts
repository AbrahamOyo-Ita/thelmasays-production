import { z } from "zod";
import { f, shapeOf, type FieldDef, type FieldSpec } from "./fields";

/**
 * WEB-001 block catalogue. Each block is a typed section with a fixed design: editors change its words, media
 * and items, and can reorder, hide, add or remove blocks the page template allows (D-026).
 */

const TINTS = [
  { value: "pink", label: "Pink" },
  { value: "burgundy", label: "Burgundy" },
  { value: "porcelain", label: "Porcelain" },
  { value: "blush", label: "Blush" },
  { value: "wine", label: "Wine" },
  { value: "rose", label: "Rose" },
] as const;
const tint = (label = "Colour") => f.select("tint", label, TINTS, { help: "Used for the card and for the artwork when there is no image." });
const demo = () => f.toggle("demo", "Show the Demo content label", { help: "Turn off only when every item here is real and approved." });
const label = (help?: string) => f.text("label", "Section label", 40, { help: help ?? "The small numbered label above the heading." });

function block<const T extends string, const F extends readonly FieldDef[]>(def: {
  type: T;
  label: string;
  description: string;
  /** Takes the next section number (01, 02...) on the page. */
  numbered?: boolean;
  fields: F;
  create: () => z.infer<z.ZodObject<{ [D in F[number] as D["key"]]: D["schema"] }>>;
}) {
  const schema = shapeOf(def.fields).extend({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), type: z.literal(def.type), hidden: z.boolean().optional() });
  return { ...def, schema, specs: def.fields.map((x) => x.spec) as FieldSpec[] };
}

export const blocks = {
  hero: block({
    type: "hero",
    label: "Home hero",
    description: "The first screen: headline, line, two buttons and the portrait.",
    fields: [
      f.text("eyebrow", "Eyebrow", 40, { required: true }),
      f.strings("lines", "Headline lines", { itemLabel: "Line", itemMax: 40, min: 1, max: 4, help: "Each line sits on its own row. Wrap words in *stars* for italic burgundy." }),
      f.textarea("intro", "Intro line", 220, { required: true }),
      f.link("primary", "Main button", { required: true }),
      f.link("secondary", "Second button"),
      f.media("portrait", "Portrait", "image", { help: "A tall portrait works best. The face stays in frame on phones." }),
    ],
    create: () => ({ eyebrow: "", lines: ["Headline"], intro: "", primary: { label: "Work with Thelma", href: "/work-with-thelma" }, secondary: { label: "", href: "" }, portrait: null }),
  }),
  page_hero: block({
    type: "page_hero",
    label: "Page hero",
    description: "The page title, an intro and an optional button.",
    numbered: true,
    fields: [label("The small label above the title."), f.headline("title", "Title", 90), f.textarea("intro", "Intro", 300), f.link("cta", "Button")],
    create: () => ({ label: "", title: "Title", intro: "", cta: { label: "", href: "" } }),
  }),
  proof_strip: block({
    type: "proof_strip",
    label: "As seen on",
    description: "A slow moving strip of media names and credentials.",
    fields: [f.text("heading", "Heading", 40, { required: true }), f.strings("items", "Names", { itemLabel: "Name", itemMax: 40, min: 3, max: 16 }), demo()],
    create: () => ({ heading: "As seen and heard on", items: ["Name", "Name", "Name"], demo: true }),
  }),
  businesses: block({
    type: "businesses",
    label: "Businesses",
    description: "One card per business, scrolling sideways on desktop.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      f.textarea("intro", "Intro", 200),
      f.list("items", "Businesses", { itemLabel: "Business", titleKey: "name", min: 1, max: 9 }, [
        f.text("name", "Name", 40, { required: true }),
        f.text("kind", "Kind", 20, { required: true, help: "One word, for example Cleaning." }),
        f.textarea("line", "Line", 160, { required: true }),
        f.link("cta", "Link", { required: true }),
        tint(),
        f.media("image", "Image", "image", { help: "Optional. Without one the card shows artwork in its colour." }),
      ]),
    ],
    create: () => ({ label: "Businesses", title: "Heading", intro: "", items: [] as never[] }),
  }),
  featured_work: block({
    type: "featured_work",
    label: "Featured work",
    description: "A large lead item and smaller ones beside it. Each can be a video or an image.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      demo(),
      f.list("items", "Items", { itemLabel: "Item", titleKey: "title", min: 1, max: 5, help: "The first item is the large one." }, [
        f.text("title", "Title", 60, { required: true }),
        f.text("meta", "Detail", 80, { help: "For example: Broadcast · Unical Radio International" }),
        f.media("media", "Video or image", "any"),
        tint(),
      ]),
    ],
    create: () => ({ label: "Featured work", title: "Heading", demo: false, items: [{ title: "Title", meta: "", media: null, tint: "pink" as const }] }),
  }),
  upcoming: block({
    type: "upcoming",
    label: "Next up",
    description: "A highlighted panel for the next event or intake. Hide it when nothing is coming up.",
    fields: [f.text("eyebrow", "Eyebrow", 30, { required: true }), f.headline("title", "Heading", 80), f.textarea("body", "Text", 200), f.link("cta", "Button"), demo()],
    create: () => ({ eyebrow: "Next up", title: "Heading", body: "", cta: { label: "", href: "" }, demo: false }),
  }),
  stats: block({
    type: "stats",
    label: "Numbers",
    description: "Big numbers that count up on a burgundy band.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      demo(),
      f.list("items", "Numbers", { itemLabel: "Number", titleKey: "label", min: 1, max: 4 }, [
        f.number("value", "Number", 0, 10_000_000),
        f.text("suffix", "After the number", 4, { help: "For example + or %." }),
        f.text("label", "Label", 60, { required: true }),
        f.toggle("isDemo", "This number is a demo", { help: "Shows (demo) next to it." }),
      ]),
    ],
    create: () => ({ label: "In numbers", title: "Heading", demo: false, items: [{ value: 0, suffix: "", label: "Label", isDemo: false }] }),
  }),
  testimonials: block({
    type: "testimonials",
    label: "Testimonials",
    description: "Quotes from clients. A quote shows only once consent is on record.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      demo(),
      f.list("items", "Quotes", { itemLabel: "Quote", titleKey: "name", min: 1, max: 6 }, [
        f.textarea("quote", "Quote", 320, { required: true }),
        f.text("name", "Name", 60, { required: true }),
        f.text("role", "Role and city", 80),
        f.toggle("consent", "Written consent is on record", { help: "Required before a real quote can show." }),
      ]),
    ],
    create: () => ({ label: "Kind words", title: "Heading", demo: false, items: [{ quote: "Quote", name: "Name", role: "", consent: false }] }),
  }),
  insights: block({
    type: "insights",
    label: "Insights and newsletter",
    description: "Three article cards and the newsletter sign-up.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      demo(),
      f.list("items", "Articles", { itemLabel: "Article", titleKey: "title", min: 0, max: 3 }, [
        f.text("title", "Title", 90, { required: true }),
        f.text("tag", "Tag", 24),
        f.text("read", "Reading time", 20),
        f.link("link", "Link"),
        f.media("image", "Image", "image"),
      ]),
      f.headline("newsletterTitle", "Newsletter heading", 60),
      f.textarea("newsletterBody", "Newsletter line", 140),
    ],
    create: () => ({ label: "Insights", title: "Heading", demo: false, items: [], newsletterTitle: "Letters from *Thelma*", newsletterBody: "" }),
  }),
  bio: block({
    type: "bio",
    label: "Biography",
    description: "Portrait beside a lead paragraph and buttons.",
    fields: [
      f.media("portrait", "Portrait", "image"),
      f.textarea("lead", "Lead paragraph", 400, { required: true }),
      f.richtext("body", "More text", 2000),
      f.link("primary", "Main button"),
      f.link("secondary", "Second button"),
    ],
    create: () => ({ portrait: null, lead: "Lead", body: "", primary: { label: "", href: "" }, secondary: { label: "", href: "" } }),
  }),
  values: block({
    type: "values",
    label: "Promises",
    description: "Up to six short promises in columns.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      f.list("items", "Promises", { itemLabel: "Promise", titleKey: "title", min: 1, max: 6 }, [f.text("title", "Title", 40, { required: true }), f.textarea("body", "Text", 200, { required: true })]),
    ],
    create: () => ({ label: "What she stands for", title: "Heading", items: [{ title: "Title", body: "Text" }] }),
  }),
  timeline: block({
    type: "timeline",
    label: "Timeline",
    description: "Milestones in order.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      demo(),
      f.list("items", "Milestones", { itemLabel: "Milestone", titleKey: "title", min: 1, max: 12 }, [
        f.text("year", "Year", 12, { required: true }),
        f.text("title", "Title", 60, { required: true }),
        f.textarea("body", "Text", 240),
      ]),
    ],
    create: () => ({ label: "Career", title: "Heading", demo: false, items: [{ year: "2026", title: "Title", body: "" }] }),
  }),
  wide_image: block({
    type: "wide_image",
    label: "Wide image or video",
    description: "One image or video across the page.",
    fields: [f.media("media", "Image or video", "any"), f.select("ratio", "Shape", [{ value: "16/9", label: "Wide (16:9)" }, { value: "21/9", label: "Cinema (21:9)" }, { value: "4/3", label: "Classic (4:3)" }]), f.text("caption", "Caption", 140), tint()],
    create: () => ({ media: null, ratio: "16/9" as const, caption: "", tint: "burgundy" as const }),
  }),
  personal_services: block({
    type: "personal_services",
    label: "Ways to work with Thelma",
    description: "Large cards that stack as you scroll. Each one links to a request.",
    fields: [
      f.list("items", "Services", { itemLabel: "Service", titleKey: "name", min: 1, max: 6 }, [
        f.text("anchor", "Link name", 30, { required: true, help: "Lower case, no spaces. Used in links like /work-with-thelma#speaking." }),
        f.text("name", "Name", 30, { required: true }),
        f.textarea("promise", "Promise", 160, { required: true }),
        f.strings("points", "Points", { itemLabel: "Point", itemMax: 80, min: 0, max: 5 }),
        f.link("cta", "Button", { required: true }),
        tint(),
        f.media("media", "Image or video", "any"),
      ]),
    ],
    create: () => ({ items: [] as never[] }),
  }),
  service_cards: block({
    type: "service_cards",
    label: "Service cards",
    description: "A row of cards, each linking to a service.",
    fields: [
      f.list("items", "Cards", { itemLabel: "Card", titleKey: "name", min: 1, max: 6 }, [
        f.text("name", "Name", 40, { required: true }),
        f.textarea("line", "Line", 160, { required: true }),
        f.link("cta", "Link", { required: true }),
        tint(),
        f.media("image", "Image", "image"),
      ]),
    ],
    create: () => ({ items: [] as never[] }),
  }),
  clean_types: block({
    type: "clean_types",
    label: "Crystal Clean services",
    description: "The four kinds of clean. Names and descriptions come from the booking form so they always match.",
    numbered: true,
    fields: [label(), f.headline("title", "Heading", 60), f.text("cardCta", "Card link text", 30, { required: true })],
    create: () => ({ label: "What we clean", title: "Heading", cardCta: "Request a quote" }),
  }),
  steps: block({
    type: "steps",
    label: "Steps",
    description: "Numbered steps beside a heading.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      f.list("items", "Steps", { itemLabel: "Step", titleKey: "title", min: 1, max: 8 }, [f.text("title", "Title", 40, { required: true }), f.textarea("body", "Text", 200, { required: true })]),
    ],
    create: () => ({ label: "How it works", title: "Heading", items: [{ title: "Title", body: "Text" }] }),
  }),
  areas_band: block({
    type: "areas_band",
    label: "Where we work",
    description: "A burgundy band with areas served and a button.",
    fields: [
      f.text("eyebrow", "Eyebrow", 30, { required: true }),
      f.headline("title", "Heading", 80),
      f.strings("areas", "Areas", { itemLabel: "Area", itemMax: 40, min: 0, max: 20 }),
      f.textarea("body", "Text after the areas", 200),
      f.link("cta", "Button"),
    ],
    create: () => ({ eyebrow: "Where we work", title: "Heading", areas: [], body: "", cta: { label: "", href: "" } }),
  }),
  contact_routes: block({
    type: "contact_routes",
    label: "Contact choices",
    description: "Large links that send each visitor to the right form.",
    fields: [f.list("items", "Choices", { itemLabel: "Choice", titleKey: "link", min: 1, max: 10 }, [f.link("link", "Choice", { required: true, help: "The text visitors see, and where it takes them." })])],
    create: () => ({ items: [{ link: { label: "Label", href: "/contact" } }] }),
  }),
  coming_soon: block({
    type: "coming_soon",
    label: "Coming soon",
    description: "A page title with a note about when it opens.",
    numbered: true,
    fields: [label(), f.headline("title", "Title", 90), f.textarea("intro", "Intro", 300), f.text("when", "When", 80), f.link("cta", "Button")],
    create: () => ({ label: "", title: "Title", intro: "", when: "", cta: { label: "Get in touch", href: "/contact" } }),
  }),
  rich_text: block({
    type: "rich_text",
    label: "Text",
    description: "Headings, paragraphs, lists and links.",
    numbered: true,
    fields: [label("Optional."), f.headline("title", "Heading", 80, { required: false }), f.richtext("body", "Text", 6000, { required: true, help: "Leave a blank line between paragraphs. Start a line with - for a list, ## for a heading. **bold**, *italic*, [link text](/page)." })],
    create: () => ({ label: "", title: "", body: "Text" }),
  }),
  media: block({
    type: "media",
    label: "Image or video",
    description: "A single image or video with an optional caption.",
    fields: [f.media("media", "Image or video", "any"), f.text("caption", "Caption", 140), f.select("width", "Width", [{ value: "contained", label: "Text width" }, { value: "wide", label: "Full width" }])],
    create: () => ({ media: null, caption: "", width: "wide" as const }),
  }),
  video_gallery: block({
    type: "video_gallery",
    label: "Video gallery",
    description: "A grid of videos from YouTube, TikTok, Facebook or uploads.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      f.list("items", "Videos", { itemLabel: "Video", titleKey: "title", min: 1, max: 12 }, [f.media("media", "Video", "video"), f.text("title", "Title", 80, { help: "Leave empty to use the video's own title." })]),
    ],
    create: () => ({ label: "Watch", title: "Heading", items: [{ media: null, title: "" }] }),
  }),
  cta_band: block({
    type: "cta_band",
    label: "Call to action",
    description: "A panel with a heading and one button.",
    fields: [
      f.text("eyebrow", "Eyebrow", 30),
      f.headline("title", "Heading", 80),
      f.textarea("body", "Text", 200),
      f.link("cta", "Button", { required: true }),
      f.select("tone", "Style", [{ value: "light", label: "Pink" }, { value: "dark", label: "Burgundy" }]),
    ],
    create: () => ({ eyebrow: "", title: "Heading", body: "", cta: { label: "Get in touch", href: "/contact" }, tone: "light" as const }),
  }),
  faq: block({
    type: "faq",
    label: "Questions",
    description: "Questions that open to show their answer.",
    numbered: true,
    fields: [
      label(),
      f.headline("title", "Heading", 60),
      f.list("items", "Questions", { itemLabel: "Question", titleKey: "question", min: 1, max: 20 }, [f.text("question", "Question", 140, { required: true }), f.richtext("answer", "Answer", 1200, { required: true })]),
    ],
    create: () => ({ label: "Questions", title: "Heading", items: [{ question: "Question", answer: "Answer" }] }),
  }),
};

export type BlockType = keyof typeof blocks;
export type BlockOf<T extends BlockType> = z.infer<(typeof blocks)[T]["schema"]>;
export type AnyBlock = { [T in BlockType]: BlockOf<T> }[BlockType];

export const blockTypes = Object.keys(blocks) as BlockType[];

export function isBlockType(t: unknown): t is BlockType {
  return typeof t === "string" && t in blocks;
}
