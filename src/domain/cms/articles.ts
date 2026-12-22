import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { UserActor } from "@/lib/auth/actor";
import { withTx, type Actor } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import { mediaUrl } from "@/lib/media-file";

import { TOPICS, TOPIC_LABEL, type ArticleStatus, type Topic } from "./topics";

export { TOPICS, TOPIC_LABEL, type ArticleStatus, type Topic };

const SERVICE: Actor = { kind: "service" };
const ANON: Actor = { kind: "anon" };
const cover = (path: string | null) => (path ? mediaUrl(path) : null);

// ------------------------------------------------------------------ public

export type ArticleCard = {
  slug: string; title: string; excerpt: string; topic: Topic; author: string; coverUrl: string | null; coverAlt: string; publishedAt: Date; words: number;
};
export type ArticleView = ArticleCard & { body: string; seoTitle: string; seoDescription: string; updatedAt: Date };

type CardRow = { slug: string; title: string; excerpt: string; topic: Topic; author_name: string; cover_path: string | null; cover_alt: string; published_at: Date; words: number };
const toCard = (r: CardRow): ArticleCard => ({
  slug: r.slug, title: r.title, excerpt: r.excerpt, topic: r.topic, author: r.author_name, coverUrl: cover(r.cover_path), coverAlt: r.cover_alt,
  publishedAt: new Date(r.published_at), words: r.words,
});

export async function listPublicArticles(opts: { limit?: number; topic?: Topic | null; offset?: number } = {}): Promise<ArticleCard[]> {
  return withTx(ANON, async (tx) =>
    (await tx.query<CardRow>("select * from cms.fn_public_articles($1, $2, $3)", [opts.limit ?? 24, opts.topic ?? null, opts.offset ?? 0])).rows.map(toCard),
  );
}

export async function getPublicArticle(slug: string): Promise<ArticleView | null> {
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) return null;
  const j = await withTx(ANON, async (tx) => (await tx.query<{ j: (CardRow & { body: string; seo_title: string; seo_description: string; updated_at: string }) | null }>(
    "select cms.fn_public_article($1) as j", [slug])).rows[0]?.j ?? null);
  if (!j) return null;
  return {
    ...toCard({ ...j, words: j.body.trim() ? j.body.trim().split(/\s+/).length : 0 }),
    body: j.body, seoTitle: j.seo_title, seoDescription: j.seo_description, updatedAt: new Date(j.updated_at),
  };
}

export async function redirectFor(path: string): Promise<string | null> {
  return withTx(ANON, async (tx) => (await tx.query<{ to: string | null }>("select cms.fn_redirect($1) as to", [path])).rows[0]?.to ?? null);
}

// ------------------------------------------------------------------ staff

export type ArticleRow = { id: string; slug: string; title: string; topic: Topic; status: ArticleStatus; coverUrl: string | null; updatedAt: Date; publishedAt: Date | null; publishAt: Date | null };
export type ArticleInput = {
  title: string; slug: string; excerpt: string; body: string; topic: Topic; author: string; coverPath: string | null; coverAlt: string; seoTitle: string; seoDescription: string;
};
export type ArticleDetail = ArticleInput & {
  id: string; status: ArticleStatus; coverUrl: string | null; publishAt: Date | null; publishedAt: Date | null; everPublished: boolean; updatedAt: Date; lastEditedByMe: boolean;
  history: { from: ArticleStatus | null; to: ArticleStatus; note: string | null; at: Date; mine: boolean }[];
  revisions: { id: string; number: number; at: Date; mine: boolean; title: string }[];
};
export type Rights = { write: boolean; publish: boolean };

export async function contentRights(actor: UserActor): Promise<Rights> {
  return withTx(actor, async (tx) =>
    (await tx.query<Rights>("select cms.can_write() as write, cms.can_publish() as publish")).rows[0]!,
  );
}

export async function listArticles(actor: UserActor): Promise<{ rights: Rights; articles: ArticleRow[] }> {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<Rights>("select cms.can_write() as write, cms.can_publish() as publish")).rows[0]!;
    const rows = (await tx.query<{ id: string; slug: string; title: string; topic: Topic; status: ArticleStatus; cover_path: string | null; updated_at: Date; published_at: Date | null; publish_at: Date | null }>(
      `select id, slug, title, topic, status, cover_path, updated_at, published_at, publish_at from cms.articles
       order by case status when 'in_review' then 0 when 'scheduled' then 1 when 'draft' then 2 when 'published' then 3 else 4 end, updated_at desc limit 300`,
    )).rows;
    return {
      rights,
      articles: rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title, topic: r.topic, status: r.status, coverUrl: cover(r.cover_path), updatedAt: r.updated_at, publishedAt: r.published_at, publishAt: r.publish_at })),
    };
  });
}

export async function getArticle(actor: UserActor, id: string): Promise<{ rights: Rights; article: ArticleDetail } | null> {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<Rights>("select cms.can_write() as write, cms.can_publish() as publish")).rows[0]!;
    const a = (await tx.query("select *, updated_by is not distinct from auth.uid() as mine_last from cms.articles where id = $1", [id])).rows[0];
    if (!a) return null;
    const history = (await tx.query<{ from_status: ArticleStatus | null; to_status: ArticleStatus; note: string | null; created_at: Date; mine: boolean }>(
      `select from_status, to_status, note, created_at, actor_id is not distinct from auth.uid() as mine from cms.article_status_history where article_id = $1 order by created_at desc, id desc limit 30`, [id],
    )).rows;
    const revisions = (await tx.query<{ id: string; number: number; created_at: Date; mine: boolean; title: string }>(
      `select id, number, created_at, created_by is not distinct from auth.uid() as mine, snapshot ->> 'title' as title from cms.article_revisions where article_id = $1 order by number desc limit 30`, [id],
    )).rows;
    return {
      rights,
      article: {
        id: a.id, title: a.title, slug: a.slug, excerpt: a.excerpt, body: a.body, topic: a.topic, author: a.author_name, coverPath: a.cover_path, coverUrl: cover(a.cover_path),
        coverAlt: a.cover_alt, seoTitle: a.seo_title, seoDescription: a.seo_description, status: a.status, publishAt: a.publish_at, publishedAt: a.published_at,
        everPublished: a.ever_published, updatedAt: a.updated_at, lastEditedByMe: a.mine_last,
        history: history.map((h) => ({ from: h.from_status, to: h.to_status, note: h.note, at: h.created_at, mine: h.mine })),
        revisions: revisions.map((r) => ({ id: r.id, number: r.number, at: r.created_at, mine: r.mine, title: r.title })),
      },
    };
  });
}

export async function saveArticle(actor: UserActor, id: string | null, d: ArticleInput): Promise<string> {
  return withTx(actor, async (tx) =>
    (await tx.query<{ id: string }>("select cms.fn_save_article($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) as id",
      [id, d.title, d.slug, d.excerpt, d.body, d.topic, d.author, d.coverPath, d.coverAlt, d.seoTitle, d.seoDescription])).rows[0]!.id,
  );
}

export async function transitionArticle(actor: UserActor, id: string, to: ArticleStatus, publishAt: Date | null, note: string | null): Promise<string> {
  return withTx(actor, async (tx) => {
    await tx.query("select cms.fn_article_transition($1, $2::cms.article_status, $3, $4)", [id, to, publishAt, note]);
    return (await tx.query<{ slug: string }>("select slug from cms.articles where id = $1", [id])).rows[0]!.slug;
  });
}

export async function restoreRevision(actor: UserActor, revisionId: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select cms.fn_restore_revision($1)", [revisionId]));
}

export async function canWriteContent(actor: UserActor): Promise<boolean> {
  return (await contentRights(actor)).write;
}

/** Cron: publish scheduled articles. Returns the slugs, so the caller can refresh their pages. */
export async function publishDueArticles(): Promise<string[]> {
  return withTx(SERVICE, async (tx) => (await tx.query<{ slug: string }>("select cms.fn_publish_due() as slug")).rows.map((r) => r.slug));
}

// ------------------------------------------------------------------ newsletter (WEB-011)

export const NEWSLETTER_POLICY_VERSION = "2026-12";
const hashToken = (t: string) => createHash("sha256").update(t, "utf8").digest();

export async function subscribe(email: string, source: string, deps: { sendEmail: SendEmail; origin: string }): Promise<void> {
  const token = randomBytes(24).toString("base64url");
  const send = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ send: boolean }>("select cms.fn_subscribe($1, $2, $3, $4) as send", [email, source, NEWSLETTER_POLICY_VERSION, hashToken(token)])).rows[0]!.send,
  );
  if (!send) return;
  const link = `${deps.origin}/newsletter/confirm?t=${token}`;
  await deps.sendEmail({
    to: email.trim().toLowerCase(),
    subject: "Confirm your letters from Thelma",
    text: `Tap to confirm you want letters from Thelma Benson:\n\n${link}\n\nOne useful email a month. If you did not ask for this, ignore this email and nothing happens.\n\nUnsubscribe at any time: ${deps.origin}/newsletter/unsubscribe?t=${token}`,
  });
}

export type ConfirmResult = "confirmed" | "expired" | "not_found" | "unsubscribed";
export async function confirmSubscription(token: string): Promise<ConfirmResult> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return "not_found";
  return withTx(SERVICE, async (tx) => (await tx.query<{ r: ConfirmResult }>("select cms.fn_confirm_subscription($1) as r", [hashToken(token)])).rows[0]!.r);
}

export async function unsubscribe(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return false;
  return withTx(SERVICE, async (tx) => (await tx.query<{ ok: boolean }>("select cms.fn_unsubscribe($1) as ok", [hashToken(token)])).rows[0]!.ok);
}
