import { z } from "zod";
import { blocks, isBlockType, type AnyBlock, type BlockType } from "./blocks";
import { f, shapeOf, collectMedia, mediaRefSchema, type FieldSpec } from "./fields";

/** Page templates: which blocks each page may hold (D-026). Routes stay in code. */

const general: BlockType[] = ["rich_text", "media", "video_gallery", "cta_band", "faq"];

export const pageTemplates = {
  home: { title: "Home", path: "/", required: ["hero"], allowed: ["hero", "proof_strip", "businesses", "featured_work", "upcoming", "stats", "testimonials", "insights", ...general] },
  about: { title: "About", path: "/about", required: ["page_hero"], allowed: ["page_hero", "bio", "values", "timeline", "wide_image", "featured_work", "testimonials", ...general] },
  "work-with-thelma": { title: "Work with Thelma", path: "/work-with-thelma", required: ["page_hero"], allowed: ["page_hero", "personal_services", "featured_work", "testimonials", ...general] },
  services: { title: "Services", path: "/services", required: ["page_hero"], allowed: ["page_hero", "service_cards", "testimonials", ...general] },
  "crystal-clean": { title: "Crystal Clean", path: "/services/crystal-clean", required: ["page_hero"], allowed: ["page_hero", "clean_types", "steps", "areas_band", "testimonials", "wide_image", ...general] },
  contact: { title: "Get in touch", path: "/contact", required: ["page_hero"], allowed: ["page_hero", "contact_routes", ...general] },
  herhaven: { title: "HerHaven", path: "/herhaven", required: ["coming_soon"], allowed: ["coming_soon", ...general] },
  jobs: { title: "Jobs", path: "/jobs", required: ["coming_soon"], allowed: ["coming_soon", ...general] },
  insights: { title: "Insights", path: "/insights", required: ["coming_soon"], allowed: ["coming_soon", ...general] },
} satisfies Record<string, { title: string; path: string; required: BlockType[]; allowed: BlockType[] }>;

export type PageKey = keyof typeof pageTemplates;
export const pageKeys = Object.keys(pageTemplates) as PageKey[];
export function isPageKey(k: string): k is PageKey {
  return k in pageTemplates;
}

export type PageDocument = { blocks: AnyBlock[] };

// ---------------------------------------------------------------- SEO (WEB-007)

export const seoFields = [
  f.text("title", "Page title", 60, { help: "Shown in search results and browser tabs. Leave empty to use the default." }),
  f.textarea("description", "Description", 159, { help: "One or two sentences for search results. Under 160 characters." }),
  f.media("image", "Share image", "image", { help: "Shown when the page is shared on WhatsApp, LinkedIn or X. 1200 by 630 works best." }),
] as const;
export const seoSchema = shapeOf(seoFields).partial();
export type Seo = z.infer<typeof seoSchema>;
export const seoSpecs: FieldSpec[] = seoFields.map((x) => x.spec);

// ---------------------------------------------------------------- site settings (WEB-013 banner, footer, contacts)

export const settingsFields = [
  f.toggle("bannerOn", "Show the announcement banner"),
  f.text("bannerText", "Banner text", 120),
  f.link("bannerLink", "Banner link"),
  f.datetime("bannerStarts", "Banner starts", { help: "Lagos time. Leave empty to start now." }),
  f.datetime("bannerEnds", "Banner ends", { help: "Lagos time. Leave empty to keep it up." }),
  f.headline("signoff", "Footer sign-off", 80),
  f.link("signoffCta", "Footer button", { required: true }),
  f.textarea("footerLine", "Footer line", 160, { required: true }),
  f.list("contacts", "Contacts by business", { itemLabel: "Contact", titleKey: "name", min: 0, max: 9 }, [f.text("name", "Business", 40, { required: true }), f.text("value", "Contact", 80, { required: true, help: "Phone, email or Coming soon." })]),
  f.list("social", "Social links", { itemLabel: "Link", titleKey: "link", min: 0, max: 8 }, [f.link("link", "Profile", { required: true, help: "For example Instagram and https://instagram.com/..." })]),
  f.text("whatsapp", "WhatsApp number", 20, { help: "International format, for example +2348031234567." }),
  f.text("place", "Location line", 40, { required: true }),
] as const;
export const settingsSchema = shapeOf(settingsFields).superRefine((s, ctx) => {
  if (s.bannerOn && !s.bannerText) ctx.addIssue({ code: "custom", path: ["bannerText"], message: "Add the banner text, or turn the banner off." });
  if (s.bannerStarts && s.bannerEnds && s.bannerEnds <= s.bannerStarts) ctx.addIssue({ code: "custom", path: ["bannerEnds"], message: "The end must be after the start." });
  if (s.whatsapp && !/^\+[1-9][0-9]{7,14}$/.test(s.whatsapp.replace(/\s/g, ""))) ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "Use international format, for example +2348031234567." });
});
export type SiteSettings = z.infer<typeof settingsSchema>;
export const settingsSpecs: FieldSpec[] = settingsFields.map((x) => x.spec);

// ---------------------------------------------------------------- validation and safe reading

export type Issue = { path: (string | number)[]; message: string };

/** Strict check for saving: every block valid, required blocks present, only allowed types. */
export function validatePage(key: PageKey, doc: unknown): { ok: true; value: PageDocument } | { ok: false; issues: Issue[] } {
  const t = pageTemplates[key];
  const issues: Issue[] = [];
  const raw = (doc as { blocks?: unknown })?.blocks;
  if (!Array.isArray(raw)) return { ok: false, issues: [{ path: [], message: "The page has no sections." }] };
  if (raw.length > 40) issues.push({ path: ["blocks"], message: "Keep a page to 40 sections or fewer." });
  const out: AnyBlock[] = [];
  const ids = new Set<string>();
  raw.forEach((b, i) => {
    const type = (b as { type?: unknown })?.type;
    if (!isBlockType(type) || !(t.allowed as BlockType[]).includes(type)) {
      issues.push({ path: ["blocks", i], message: `A ${String(type)} section is not allowed on this page.` });
      return;
    }
    const r = blocks[type].schema.safeParse(b);
    if (!r.success) {
      for (const iss of r.error.issues) issues.push({ path: ["blocks", i, ...iss.path.map((p) => (typeof p === "symbol" ? String(p) : p))], message: iss.message });
      return;
    }
    if (ids.has(r.data.id)) issues.push({ path: ["blocks", i, "id"], message: "Two sections share an id." });
    ids.add(r.data.id);
    out.push(r.data as AnyBlock);
  });
  // Exactly one H1 per page: only one title section may be visible.
  if (out.filter((b) => !b.hidden && (b.type === "hero" || b.type === "page_hero" || b.type === "coming_soon")).length > 1) {
    issues.push({ path: ["blocks"], message: "A page can have only one title section. Hide or remove the extra one." });
  }
  for (const req of t.required as BlockType[]) {
    if (!out.some((b) => b.type === req && !b.hidden)) issues.push({ path: ["blocks"], message: `This page needs a visible ${blocks[req].label} section.` });
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: { blocks: out } };
}

/**
 * Lenient read for rendering: a block that no longer validates falls back to the default block with the same id
 * (or is dropped), so a bad document never breaks a live page (WEB-001 edge cases).
 */
export function readPage(key: PageKey, doc: unknown, fallback: PageDocument, onIssue?: (msg: string) => void): PageDocument {
  const raw = (doc as { blocks?: unknown })?.blocks;
  if (!Array.isArray(raw)) return fallback;
  const allowed = pageTemplates[key].allowed as BlockType[];
  const out: AnyBlock[] = [];
  for (const b of raw) {
    const type = (b as { type?: unknown })?.type;
    if (!isBlockType(type) || !allowed.includes(type)) {
      onIssue?.(`${key}: dropped unknown block ${String(type)}`);
      continue;
    }
    const r = blocks[type].schema.safeParse(b);
    if (r.success) out.push(r.data as AnyBlock);
    else {
      const id = (b as { id?: unknown }).id;
      const d = fallback.blocks.find((x) => x.id === id && x.type === type);
      onIssue?.(`${key}: block ${String(id)} failed validation, ${d ? "using default" : "dropped"}`);
      if (d) out.push(d);
    }
  }
  return { blocks: out };
}

export function readSettings(doc: unknown, fallback: SiteSettings): SiteSettings {
  const r = settingsSchema.safeParse(doc);
  return r.success ? r.data : fallback;
}

export function readSeo(doc: unknown): Seo {
  const r = seoSchema.safeParse(doc ?? {});
  return r.success ? r.data : {};
}

/** Every library media id used in a document (blocks, SEO or settings). */
export function mediaInPage(doc: PageDocument, seo?: Seo): string[] {
  const out = new Set<string>();
  for (const b of doc.blocks) collectMedia(blocks[b.type].specs, b as Record<string, unknown>, out);
  if (seo?.image) out.add(seo.image);
  return [...out].filter((id) => mediaRefSchema.safeParse(id).success);
}

/** Numbers 01, 02... for blocks that carry a section label, in page order, skipping hidden ones. */
export function sectionNumbers(doc: PageDocument): Map<string, string> {
  const m = new Map<string, string>();
  let n = 0;
  for (const b of doc.blocks) if (!b.hidden && blocks[b.type].numbered) m.set(b.id, String(++n).padStart(2, "0"));
  return m;
}

export function newBlockId(type: string): string {
  return `${type.replace(/_/g, "-").slice(0, 24)}-${Math.random().toString(36).slice(2, 8)}`;
}
