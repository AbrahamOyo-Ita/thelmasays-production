"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { blocksSchema, PAGE_SLUG } from "@/domain/cms/blocks";
import { savePage, transitionPage } from "@/domain/cms/pages";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";

export type PageState = { ok: boolean; message: string; fields?: Record<string, string>; id?: string; preview?: boolean } | null;
const fail = (message: string, fields?: Record<string, string>): PageState => ({ ok: false, message, fields });
const NOT_LIVE = "Connect the database to save pages. The editor works in the preview.";

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}

const pageInput = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  title: z.string().trim().min(3, "Give the page a title of at least 3 characters.").max(120, "Keep the title under 120 characters."),
  slug: z.string().trim().toLowerCase().min(3, "Use at least 3 characters.").max(60, "Keep the address under 60 characters.")
    .regex(PAGE_SLUG, "Use lowercase words joined by hyphens, like partner-with-us."),
  seoTitle: z.string().trim().max(70, "Search titles over 70 characters get cut off."),
  seoDescription: z.string().trim().max(159, "Keep the search description under 160 characters."),
  blocks: z.string().max(400_000, "This page is too big. Split it into two."),
});

/** WEB-001: save the draft. A live page keeps showing its published version until a publisher publishes again. */
export async function savePageAction(_: PageState, form: FormData): Promise<PageState> {
  const parsed = pageInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const d = parsed.data;
  let raw: unknown;
  try {
    raw = JSON.parse(d.blocks);
  } catch {
    return fail("The blocks could not be read. Reload the page and try again.");
  }
  const blocks = blocksSchema.safeParse(raw);
  if (!blocks.success) {
    const fields = Object.fromEntries(blocks.error.issues.map((i) => [`block.${String(i.path[0] ?? "")}`, i.message]));
    return fail("Check the highlighted blocks.", fields);
  }
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    const id = await savePage(actor, d.id || null, { slug: d.slug, title: d.title, seoTitle: d.seoTitle, seoDescription: d.seoDescription, blocks: blocks.data });
    revalidatePath("/admin/content/pages");
    return { ok: true, message: d.id ? "Draft saved." : "Page created as a draft.", id, preview: form.get("intent") === "preview" };
  } catch (error) {
    const e = fromDatabaseError(error);
    if (e.code === "VALIDATION_FAILED" && /address/.test(e.message)) return fail("Check the highlighted fields.", { slug: e.message });
    return fail(e.message);
  }
}

const transitionInput = z.object({ id: z.uuid(), to: z.enum(["draft", "published", "archived"]) });

export async function pageStatusAction(_: PageState, form: FormData): Promise<PageState> {
  const parsed = transitionInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Choose what to do.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    const { slug, version } = await transitionPage(actor, parsed.data.id, parsed.data.to);
    revalidatePath(`/${slug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/admin/content/pages");
    revalidatePath(`/admin/content/pages/${parsed.data.id}`);
    const done = { published: `Version ${version} is live.`, draft: "Unpublished. The page is offline.", archived: "Archived." };
    return { ok: true, message: done[parsed.data.to] };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}
