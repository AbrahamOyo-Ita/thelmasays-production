"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { restoreRevision, saveArticle, transitionArticle, type ArticleStatus } from "@/domain/cms/articles";
import { TOPICS } from "@/domain/cms/topics";
import { kickNotifications } from "@/domain/ntf/kick";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import { COVER_PATH } from "@/lib/media-file";

export type ContentState = { ok: boolean; message: string; fields?: Record<string, string>; id?: string } | null;

const fail = (message: string, fields?: Record<string, string>): ContentState => ({ ok: false, message, fields });
const NOT_LIVE = "Connect the database to save articles. Everything else on this screen works in the preview.";

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}

/** Public pages that show articles: refresh them as soon as something changes (WEB-014). */
function refreshPublic(slugs: string[]) {
  revalidatePath("/");
  revalidatePath("/insights");
  revalidatePath("/sitemap.xml");
  for (const s of slugs) revalidatePath(`/insights/${s}`);
}

const articleInput = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  title: z.string().trim().min(3, "Give the article a title of at least 3 characters.").max(140, "Keep the title under 140 characters."),
  slug: z.string().trim().toLowerCase().min(3, "Use at least 3 characters.").max(90)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase words joined by hyphens, like hiring-checklist."),
  excerpt: z.string().trim().max(300, "Keep the summary under 300 characters."),
  body: z.string().max(60000, "This article is too long. Split it into two."),
  topic: z.enum(TOPICS),
  author: z.string().trim().min(2, "Name the author.").max(80),
  coverPath: z.union([z.literal(""), z.string().regex(COVER_PATH, "Upload the cover again.")]),
  coverAlt: z.string().trim().max(200, "Keep the description under 200 characters."),
  seoTitle: z.string().trim().max(70, "Search titles over 70 characters get cut off."),
  seoDescription: z.string().trim().max(159, "Keep the search description under 160 characters."),
  previousSlug: z.string().optional(),
});

/** WEB-002: save a draft, or a publisher's edit to a live article (which stores a revision). */
export async function saveArticleAction(_: ContentState, form: FormData): Promise<ContentState> {
  const parsed = articleInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const d = parsed.data;
  if (d.coverPath && d.coverAlt.length < 3) return fail("Check the highlighted fields.", { coverAlt: "Describe the cover image for people who cannot see it." });
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    const id = await saveArticle(actor, d.id || null, {
      title: d.title, slug: d.slug, excerpt: d.excerpt, body: d.body, topic: d.topic, author: d.author,
      coverPath: d.coverPath || null, coverAlt: d.coverAlt, seoTitle: d.seoTitle, seoDescription: d.seoDescription,
    });
    refreshPublic([d.slug, ...(d.previousSlug && d.previousSlug !== d.slug ? [d.previousSlug] : [])]);
    revalidatePath("/admin/content");
    return { ok: true, message: d.id ? "Saved." : "Draft created.", id };
  } catch (error) {
    const e = fromDatabaseError(error);
    if (e.code === "VALIDATION_FAILED" && /address/.test(e.message)) return fail("Check the highlighted fields.", { slug: e.message });
    return fail(e.message);
  }
}

const transitionInput = z.object({
  id: z.uuid(),
  to: z.enum(["draft", "in_review", "scheduled", "published", "archived"]),
  publishAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)]).optional(),
  note: z.string().trim().max(500).optional(),
});

/** WEB-002: review, publish, schedule, unpublish and archive. */
export async function articleStatusAction(_: ContentState, form: FormData): Promise<ContentState> {
  const parsed = transitionInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Choose a date and time to publish.");
  const d = parsed.data;
  if (d.to === "scheduled" && !d.publishAt) return fail("Choose a date and time to publish.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    const publishAt = d.publishAt ? new Date(`${d.publishAt}:00+01:00`) : null;
    const slug = await transitionArticle(actor, d.id, d.to as ArticleStatus, publishAt, d.note || null);
    refreshPublic([slug]);
    revalidatePath("/admin/content");
    revalidatePath(`/admin/content/${d.id}`);
    kickNotifications();
    const done: Record<string, string> = {
      in_review: "Sent for review. Publishers have been told.", draft: "Moved back to draft.", scheduled: "Scheduled.",
      published: "Published. It is live now.", archived: "Archived. It is no longer on the site.",
    };
    return { ok: true, message: done[d.to]! };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

/** WEB-004 */
export async function restoreRevisionAction(_: ContentState, form: FormData): Promise<ContentState> {
  const id = z.uuid().safeParse(form.get("revisionId"));
  const articleId = z.uuid().safeParse(form.get("articleId"));
  if (!id.success || !articleId.success) return fail("Choose a revision.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    await restoreRevision(actor, id.data);
    revalidatePath(`/admin/content/${articleId.data}`);
    refreshPublic([String(form.get("slug") ?? "")].filter(Boolean));
    return { ok: true, message: "Revision restored." };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}
