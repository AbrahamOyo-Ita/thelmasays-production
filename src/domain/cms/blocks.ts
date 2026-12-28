import { z } from "@/lib/zod";
import { PAGE_IMAGE_PATH } from "@/lib/media-file";

/**
 * WEB-001: the ten typed blocks a page is built from. Client-safe: the editor, the server action and the public
 * renderer all use this one schema. The renderer parses again and skips anything that does not match.
 */

const text = (max: number) => z.string().trim().max(max);
const req = (max: number, what: string) => z.string().trim().min(1, `Add ${what}.`).max(max, `Keep ${what} under ${max} characters.`);
/** Site paths, anchors or https links only. */
const href = z.string().trim().regex(/^(\/[a-zA-Z0-9/#?=&._-]*|https:\/\/[^\s<>"']+)$/, "Use a site path like /contact, or a full https link.");
const image = z.object({ path: z.string().regex(PAGE_IMAGE_PATH, "Upload the image again."), alt: req(200, "a description of the image") });

export const BLOCK_TYPES = ["hero", "rich_text", "media", "video", "card_grid", "cta_band", "faq", "testimonials", "stats", "form_embed", "event_list"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hero"), eyebrow: text(60), title: req(120, "a headline"), intro: text(400), ctaLabel: text(40), ctaHref: z.union([z.literal(""), href]) }),
  z.object({ type: z.literal("rich_text"), body: req(20000, "some text") }),
  z.object({ type: z.literal("media"), image, caption: text(200) }),
  z.object({ type: z.literal("video"), mediaId: z.uuid(), title: text(120) }),
  z.object({
    type: z.literal("card_grid"),
    title: text(120),
    cards: z.array(z.object({ title: req(80, "a card title"), body: text(300), href: z.union([z.literal(""), href]) })).min(1, "Add at least one card.").max(9, "Up to 9 cards."),
  }),
  z.object({ type: z.literal("cta_band"), title: req(120, "a headline"), body: text(300), ctaLabel: req(40, "button text"), ctaHref: href }),
  z.object({
    type: z.literal("faq"),
    title: text(120),
    items: z.array(z.object({ q: req(200, "a question"), a: req(2000, "an answer") })).min(1, "Add at least one question.").max(20, "Up to 20 questions."),
  }),
  z.object({
    type: z.literal("testimonials"),
    title: text(120),
    // CLAUDE.md 12: only real words from real people, with their permission. No photos.
    items: z.array(z.object({ quote: req(500, "the quote"), name: req(80, "the person's name"), role: text(80) })).min(1, "Add at least one testimonial.").max(6, "Up to 6."),
    permission: z.boolean().refine((v) => v, "Confirm you have written permission to publish these words."),
  }),
  z.object({
    type: z.literal("stats"),
    title: text(120),
    items: z.array(z.object({ value: req(20, "a figure"), label: req(80, "a label") })).min(1, "Add at least one figure.").max(6, "Up to 6 figures."),
    source: req(200, "where these figures come from"),
  }),
  z.object({ type: z.literal("form_embed"), form: z.enum(["newsletter", "contact"]), title: text(120) }),
  z.object({ type: z.literal("event_list"), title: text(120), limit: z.number().int().min(1).max(6) }),
]);
export type Block = z.infer<typeof blockSchema>;
export const blocksSchema = z.array(blockSchema).max(40, "A page can have up to 40 blocks.");

export const BLOCK_LABEL: Record<BlockType, string> = {
  hero: "Hero", rich_text: "Rich text", media: "Image", video: "Video", card_grid: "Card grid", cta_band: "Call to action", faq: "FAQ",
  testimonials: "Testimonials", stats: "Stats", form_embed: "Form", event_list: "Event list",
};

export function emptyBlock(type: BlockType): Block {
  switch (type) {
    case "hero": return { type, eyebrow: "", title: "", intro: "", ctaLabel: "", ctaHref: "" };
    case "rich_text": return { type, body: "" };
    case "media": return { type, image: { path: "", alt: "" }, caption: "" };
    case "video": return { type, mediaId: "", title: "" };
    case "card_grid": return { type, title: "", cards: [{ title: "", body: "", href: "" }] };
    case "cta_band": return { type, title: "", body: "", ctaLabel: "", ctaHref: "" };
    case "faq": return { type, title: "Questions", items: [{ q: "", a: "" }] };
    case "testimonials": return { type, title: "", items: [{ quote: "", name: "", role: "" }], permission: false };
    case "stats": return { type, title: "", items: [{ value: "", label: "" }], source: "" };
    case "form_embed": return { type, form: "newsletter", title: "" };
    case "event_list": return { type, title: "Coming up", limit: 3 };
  }
}

/** Parse what the renderer reads: valid blocks only, in order. */
export function liveBlocks(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((b) => {
    const r = blockSchema.safeParse(b);
    return r.success ? [r.data] : [];
  });
}

export const PAGE_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
