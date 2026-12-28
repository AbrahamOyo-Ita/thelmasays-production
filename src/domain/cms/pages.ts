import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { databaseConfigured, withTx, type Actor } from "@/lib/db/server";
import { DomainError } from "@/lib/db/errors";
import { liveBlocks, type Block } from "./blocks";

const ANON: Actor = { kind: "anon" };

export type PageStatus = "draft" | "published" | "archived";
export type PublicPage = { slug: string; title: string; seoTitle: string; seoDescription: string; blocks: Block[]; publishedAt: Date; updatedAt: Date };

/** WEB-001: the published snapshot of a page, or null. */
export async function loadPublicPage(slug: string): Promise<PublicPage | null> {
  if (!databaseConfigured()) return null;
  const j = await withTx(ANON, async (tx) =>
    (await tx.query<{ j: { slug: string; title: string; seo_title: string; seo_description: string; blocks: unknown; published_at: string; updated_at: string } | null }>(
      "select cms.fn_public_page($1) as j", [slug])).rows[0]?.j ?? null);
  if (!j) return null;
  return { slug: j.slug, title: j.title, seoTitle: j.seo_title, seoDescription: j.seo_description, blocks: liveBlocks(j.blocks), publishedAt: new Date(j.published_at), updatedAt: new Date(j.updated_at) };
}

export async function publicPageSlugs(): Promise<{ slug: string; publishedAt: Date }[]> {
  if (!databaseConfigured()) return [];
  try {
    return await withTx(ANON, async (tx) =>
      (await tx.query<{ slug: string; published_at: Date }>("select * from cms.fn_public_page_slugs()")).rows.map((r) => ({ slug: r.slug, publishedAt: r.published_at })));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- admin

export type PageRow = { id: string; slug: string; title: string; status: PageStatus; liveVersion: number; updatedAt: Date; publishedAt: Date | null };
export type PageDetail = PageRow & { seoTitle: string; seoDescription: string; blocks: unknown[]; pending: boolean };

export async function listPages(actor: UserActor): Promise<{ rights: { write: boolean; publish: boolean }; pages: PageRow[] }> {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<{ write: boolean; publish: boolean }>("select cms.can_write() as write, cms.can_publish() as publish")).rows[0]!;
    if (!rights.write) return { rights, pages: [] };
    const pages = (await tx.query<{ id: string; slug: string; title: string; status: PageStatus; live_version: number; updated_at: Date; published_at: Date | null }>(
      "select id, slug, title, status, live_version, updated_at, published_at from cms.pages order by updated_at desc limit 200")).rows
      .map<PageRow>((r) => ({ id: r.id, slug: r.slug, title: r.title, status: r.status, liveVersion: r.live_version, updatedAt: r.updated_at, publishedAt: r.published_at }));
    return { rights, pages };
  });
}

export async function getPage(actor: UserActor, id: string): Promise<{ rights: { write: boolean; publish: boolean }; page: PageDetail } | null> {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<{ write: boolean; publish: boolean }>("select cms.can_write() as write, cms.can_publish() as publish")).rows[0]!;
    const r = (await tx.query<{ id: string; slug: string; title: string; status: PageStatus; live_version: number; updated_at: Date; published_at: Date | null; seo_title: string; seo_description: string; blocks: unknown[]; pending: boolean }>(
      `select id, slug, title, status, live_version, updated_at, published_at, seo_title, seo_description, blocks,
         status = 'published' and live is distinct from jsonb_build_object('title', title, 'seo_title', seo_title, 'seo_description', seo_description, 'blocks', blocks) as pending
       from cms.pages where id = $1`, [id])).rows[0];
    if (!r) return null;
    return { rights, page: { id: r.id, slug: r.slug, title: r.title, status: r.status, liveVersion: r.live_version, updatedAt: r.updated_at, publishedAt: r.published_at, seoTitle: r.seo_title, seoDescription: r.seo_description, blocks: r.blocks, pending: r.pending } };
  });
}

export async function savePage(actor: UserActor, id: string | null, d: { slug: string; title: string; seoTitle: string; seoDescription: string; blocks: Block[] }): Promise<string> {
  return withTx(actor, async (tx) => {
    const ids = d.blocks.flatMap((b) => b.type === "video" ? [b.mediaId] : []);
    const paths = d.blocks.flatMap((b) => b.type === "media" && b.image.path.startsWith("library/") ? [b.image.path] : []);
    if (ids.length || paths.length) {
      const r = await tx.query<{ id: string }>(
        "select id from cms.media where status = 'ready' and (id = any($1::uuid[]) or storage_path = any($2::text[]))",
        [ids, paths],
      );
      if (r.rows.length !== new Set([...ids, ...paths]).size) {
        throw new DomainError("VALIDATION_FAILED", "One of the images or videos is unavailable. Choose a ready item from the media library.");
      }
    }
    return (await tx.query<{ id: string }>("select cms.fn_save_page($1, $2, $3, $4, $5, $6::jsonb) as id", [id, d.slug, d.title, d.seoTitle, d.seoDescription, JSON.stringify(d.blocks)])).rows[0]!.id;
  });
}

export async function transitionPage(actor: UserActor, id: string, to: PageStatus): Promise<{ slug: string; version: number }> {
  return withTx(actor, async (tx) => {
    const version = (await tx.query<{ v: number }>("select cms.fn_page_transition($1, $2::cms.page_status) as v", [id, to])).rows[0]!.v;
    const slug = (await tx.query<{ slug: string }>("select slug from cms.pages where id = $1", [id])).rows[0]!.slug;
    return { slug, version };
  });
}
