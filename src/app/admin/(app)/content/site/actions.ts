"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { endAnnouncement, POLICY_SLUGS, publishBlock, publishPolicy, saveAnnouncement, saveBlock, savePolicy, type BlockContent } from "@/domain/cms/site-content";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/lib/money";

export type SiteState = { ok: boolean; message: string; fields?: Record<string, string> } | null;
const fail = (message: string, fields?: Record<string, string>): SiteState => ({ ok: false, message, fields });
const NOT_LIVE = "Connect the database to save site content. You are looking at the preview.";

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}

function refresh(key?: string) {
  revalidatePath("/admin/content/site");
  if (!key || key.startsWith("business.")) revalidatePath("/");
  if (!key || key.startsWith("service.")) revalidatePath("/work-with-thelma");
}

const blockInput = z.object({
  key: z.string().regex(/^(business|service)\.[a-z0-9-]+$/),
  name: z.string().trim().min(1, "Give it a name.").max(80, "Keep the name under 80 characters."),
  line: z.string().trim().max(240, "Keep the line under 240 characters."),
  points: z.string().max(700),
  cta_label: z.string().trim().min(1, "Name the button.").max(40, "Keep the button under 40 characters."),
  price_mode: z.enum(["quote", "from", "fixed"]),
  price: z.string().trim().max(20),
});

/** WEB-005, WEB-006: save the draft of a card. Nothing changes on the site until a publisher publishes it. */
export async function saveBlockAction(_: SiteState, form: FormData): Promise<SiteState> {
  const parsed = blockInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const d = parsed.data;
  const points = d.points.split("\n").map((p) => p.trim()).filter(Boolean);
  if (points.length > 5 || points.some((p) => p.length > 120)) return fail("Check the highlighted fields.", { points: "Up to 5 points, each under 120 characters." });
  let kobo: bigint | null = null;
  if (d.price_mode !== "quote") {
    kobo = parseNairaInput(d.price);
    if (kobo === null || kobo <= 0n) return fail("Check the highlighted fields.", { price: "Enter the price in naira, like 150,000." });
  }
  const draft: BlockContent = { name: d.name, cta_label: d.cta_label, ...(d.line ? { line: d.line } : {}), ...(points.length && d.key.startsWith("service.") ? { points } : {}) };
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    await saveBlock(actor, d.key, draft, d.price_mode, kobo);
    refresh();
    return { ok: true, message: "Draft saved. A publisher puts it live." };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

export async function publishBlockAction(_: SiteState, form: FormData): Promise<SiteState> {
  const key = z.string().regex(/^(business|service)\.[a-z0-9-]+$/).safeParse(form.get("key"));
  if (!key.success) return fail("Choose a card.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    await publishBlock(actor, key.data);
    refresh(key.data);
    return { ok: true, message: "Live now. Your approval of the price is recorded." };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

const policyInput = z.object({
  slug: z.enum(POLICY_SLUGS),
  title: z.string().trim().min(3, "Give it a title.").max(80),
  body: z.string().max(60000, "This policy is too long."),
});

export async function savePolicyAction(_: SiteState, form: FormData): Promise<SiteState> {
  const parsed = policyInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    await savePolicy(actor, parsed.data.slug, parsed.data.title, parsed.data.body);
    revalidatePath("/admin/content/site");
    return { ok: true, message: "Draft saved." };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

export async function publishPolicyAction(_: SiteState, form: FormData): Promise<SiteState> {
  const slug = z.enum(POLICY_SLUGS).safeParse(form.get("slug"));
  if (!slug.success) return fail("Choose a policy.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    const v = await publishPolicy(actor, slug.data);
    revalidatePath("/admin/content/site");
    revalidatePath(`/policies/${slug.data}`);
    return { ok: true, message: `Version ${v} is live.` };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const bannerInput = z.object({
  message: z.string().trim().min(3, "Write the message.").max(140, "Keep it under 140 characters."),
  href: z.union([z.literal(""), z.string().trim().regex(/^(\/[a-z0-9/#?=&-]*|https:\/\/[^\s<>"']+)$/, "Use a site path like /events, or a full https link.")]),
  label: z.string().trim().max(30, "Keep the link text under 30 characters."),
  startsAt: z.string().regex(LOCAL, "Choose when it starts."),
  endsAt: z.string().regex(LOCAL, "Choose when it ends."),
});

/** WEB-013: one banner at a time. Lagos time. */
export async function saveBannerAction(_: SiteState, form: FormData): Promise<SiteState> {
  const parsed = bannerInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const d = parsed.data;
  if (Boolean(d.href) !== Boolean(d.label)) return fail("Check the highlighted fields.", { label: "Add both a link and its text, or neither." });
  const startsAt = new Date(`${d.startsAt}:00+01:00`);
  const endsAt = new Date(`${d.endsAt}:00+01:00`);
  if (endsAt <= startsAt) return fail("Check the highlighted fields.", { endsAt: "The end must be after the start." });
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    await saveAnnouncement(actor, { message: d.message, href: d.href, label: d.label, startsAt, endsAt });
    revalidatePath("/admin/content/site");
    revalidatePath("/api/announcement");
    return { ok: true, message: "Banner saved. It shows on the site within a minute of its start." };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

export async function endBannerAction(_: SiteState, form: FormData): Promise<SiteState> {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return fail("Choose a banner.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    await endAnnouncement(actor, id.data);
    revalidatePath("/admin/content/site");
    revalidatePath("/api/announcement");
    return { ok: true, message: "Banner taken down." };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}
