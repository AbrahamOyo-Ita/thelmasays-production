import "server-only";
import { cache } from "react";
import { businesses as demoBusinesses, personalServices as demoServices } from "@/content/demo";
import type { UserActor } from "@/lib/auth/actor";
import { databaseConfigured, withTx, type Actor } from "@/lib/db/server";
import { formatNaira } from "@/lib/money";

const ANON: Actor = { kind: "anon" };

export type PriceMode = "quote" | "from" | "fixed";
export type BlockContent = { name?: string; line?: string; points?: string[]; cta_label?: string };
export type PublicBlock = { key: string; content: BlockContent | null; priceMode: PriceMode; priceKobo: bigint | null };

/** WEB-006: a price shows only once a publisher approved it. Otherwise the outcome is a quote. */
export function priceText(mode: PriceMode, kobo: bigint | null): string {
  if (mode === "quote" || kobo === null) return "Request a quote";
  return mode === "from" ? `From ${formatNaira(kobo)}` : formatNaira(kobo);
}

const publicBlocks = cache(async (): Promise<Map<string, PublicBlock>> => {
  if (!databaseConfigured()) return new Map();
  try {
    const rows = await withTx(ANON, async (tx) =>
      (await tx.query<{ key: string; content: BlockContent | null; price_mode: PriceMode; price_kobo: string | null }>("select * from cms.fn_public_blocks()")).rows,
    );
    return new Map(rows.map((r) => [r.key, { key: r.key, content: r.content, priceMode: r.price_mode, priceKobo: r.price_kobo === null ? null : BigInt(r.price_kobo) }]));
  } catch (error) {
    // The written defaults still render: the site never goes blank because the content table is unreachable.
    console.error("site blocks failed", (error as { code?: string }).code ?? "unknown");
    return new Map();
  }
});

export type BusinessCard = (typeof demoBusinesses)[number] & { price: string };
export type ServiceCard = (typeof demoServices)[number] & { price: string };

/** Business cards: published words over the written defaults, plus the approved price. */
export async function loadBusinessCards(): Promise<BusinessCard[]> {
  const live = await publicBlocks();
  return demoBusinesses.map((b) => {
    const blk = live.get(`business.${b.slug}`);
    const c = blk?.content ?? {};
    return {
      ...b,
      name: c.name ?? b.name,
      line: c.line ?? b.line,
      cta: { ...b.cta, label: c.cta_label ?? b.cta.label },
      price: priceText(blk?.priceMode ?? "quote", blk?.priceKobo ?? null),
    };
  });
}

export async function loadServiceCards(): Promise<ServiceCard[]> {
  const live = await publicBlocks();
  return demoServices.map((s) => {
    const blk = live.get(`service.${s.id}`);
    const c = blk?.content ?? {};
    return {
      ...s,
      name: c.name ?? s.name,
      promise: c.line ?? s.promise,
      points: c.points?.length ? c.points : s.points,
      cta: c.cta_label ?? s.cta,
      price: priceText(blk?.priceMode ?? "quote", blk?.priceKobo ?? null),
    };
  });
}

// ---------------------------------------------------------------- policies (WEB-005)

export const POLICY_SLUGS = ["privacy", "terms", "booking-and-refunds"] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];
export const POLICY_TITLE: Record<PolicySlug, string> = { privacy: "Privacy notice", terms: "Terms of use", "booking-and-refunds": "Booking and refunds" };
export const isPolicySlug = (v: string): v is PolicySlug => (POLICY_SLUGS as readonly string[]).includes(v);

export type PublicPolicy = { slug: string; title: string; version: number; body: string; publishedAt: Date };

export async function loadPolicy(slug: PolicySlug): Promise<PublicPolicy | null> {
  if (!databaseConfigured()) return null;
  try {
    const r = await withTx(ANON, async (tx) =>
      (await tx.query<{ slug: string; title: string; version: number; body: string; published_at: Date }>("select * from cms.fn_public_policies() where slug = $1", [slug])).rows[0],
    );
    return r ? { slug: r.slug, title: r.title, version: r.version, body: r.body, publishedAt: new Date(r.published_at) } : null;
  } catch (error) {
    console.error("policy read failed", (error as { code?: string }).code ?? "unknown");
    return null;
  }
}

// ---------------------------------------------------------------- announcement (WEB-013)

export type Announcement = { message: string; linkHref: string | null; linkLabel: string | null; endsAt: Date };

export async function loadAnnouncement(): Promise<Announcement | null> {
  if (!databaseConfigured()) return null;
  const r = await withTx(ANON, async (tx) =>
    (await tx.query<{ message: string; link_href: string | null; link_label: string | null; ends_at: Date }>("select * from cms.fn_public_announcement()")).rows[0],
  );
  return r ? { message: r.message, linkHref: r.link_href, linkLabel: r.link_label, endsAt: new Date(r.ends_at) } : null;
}

// ---------------------------------------------------------------- admin

export type AdminBlock = {
  key: string;
  label: string;
  draft: BlockContent;
  live: BlockContent | null;
  draftPriceMode: PriceMode;
  draftPriceKobo: bigint | null;
  livePriceMode: PriceMode;
  livePriceKobo: bigint | null;
  priceApprovedAt: Date | null;
  publishedAt: Date | null;
  pending: boolean;
};
export type AdminPolicy = { slug: string; title: string; draftBody: string; body: string | null; version: number; publishedAt: Date | null; pending: boolean };
export type AdminAnnouncement = { id: string; message: string; linkHref: string | null; linkLabel: string | null; startsAt: Date; endsAt: Date; endedAt: Date | null };

const big = (v: string | null) => (v === null ? null : BigInt(v));

export async function loadSiteAdmin(actor: UserActor) {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<{ write: boolean; publish: boolean }>("select cms.can_write() as write, cms.can_publish() as publish")).rows[0]!;
    if (!rights.write) return { rights, blocks: [], policies: [], announcements: [] };
    const blocks = (await tx.query<{
      key: string; label: string; draft: BlockContent; live: BlockContent | null; draft_price_mode: PriceMode; draft_price_kobo: string | null;
      live_price_mode: PriceMode; live_price_kobo: string | null; price_approved_at: Date | null; published_at: Date | null;
    }>("select * from cms.site_blocks order by key")).rows.map<AdminBlock>((r) => ({
      key: r.key, label: r.label, draft: r.draft, live: r.live,
      draftPriceMode: r.draft_price_mode, draftPriceKobo: big(r.draft_price_kobo), livePriceMode: r.live_price_mode, livePriceKobo: big(r.live_price_kobo),
      priceApprovedAt: r.price_approved_at, publishedAt: r.published_at,
      pending: JSON.stringify(r.draft) !== JSON.stringify(r.live ?? {}) || r.draft_price_mode !== r.live_price_mode || r.draft_price_kobo !== r.live_price_kobo,
    }));
    const policies = (await tx.query<{ slug: string; title: string; draft_body: string; body: string | null; version: number; published_at: Date | null }>(
      "select slug, title, draft_body, body, version, published_at from cms.policies order by slug",
    )).rows.map<AdminPolicy>((r) => ({ slug: r.slug, title: r.title, draftBody: r.draft_body, body: r.body, version: r.version, publishedAt: r.published_at, pending: r.draft_body !== (r.body ?? "") }));
    const announcements = (await tx.query<{ id: string; message: string; link_href: string | null; link_label: string | null; starts_at: Date; ends_at: Date; ended_at: Date | null }>(
      "select id, message, link_href, link_label, starts_at, ends_at, ended_at from cms.announcements order by created_at desc limit 5",
    )).rows.map<AdminAnnouncement>((r) => ({ id: r.id, message: r.message, linkHref: r.link_href, linkLabel: r.link_label, startsAt: r.starts_at, endsAt: r.ends_at, endedAt: r.ended_at }));
    return { rights, blocks, policies, announcements };
  });
}

export async function saveBlock(actor: UserActor, key: string, draft: BlockContent, mode: PriceMode, kobo: bigint | null) {
  await withTx(actor, (tx) => tx.query("select cms.fn_save_block($1, $2::jsonb, $3, $4)", [key, JSON.stringify(draft), mode, kobo === null ? null : kobo.toString()]));
}
export async function publishBlock(actor: UserActor, key: string) {
  await withTx(actor, (tx) => tx.query("select cms.fn_publish_block($1)", [key]));
}
export async function savePolicy(actor: UserActor, slug: string, title: string, body: string) {
  await withTx(actor, (tx) => tx.query("select cms.fn_save_policy($1, $2, $3)", [slug, title, body]));
}
export async function publishPolicy(actor: UserActor, slug: string): Promise<number> {
  return withTx(actor, async (tx) => (await tx.query<{ v: number }>("select cms.fn_publish_policy($1) as v", [slug])).rows[0]!.v);
}
export async function saveAnnouncement(actor: UserActor, a: { message: string; href: string; label: string; startsAt: Date; endsAt: Date }) {
  await withTx(actor, (tx) => tx.query("select cms.fn_save_announcement($1, $2, $3, $4, $5)", [a.message, a.href, a.label, a.startsAt, a.endsAt]));
}
export async function endAnnouncement(actor: UserActor, id: string) {
  await withTx(actor, (tx) => tx.query("select cms.fn_end_announcement($1)", [id]));
}
