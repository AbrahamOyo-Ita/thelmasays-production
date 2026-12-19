import "server-only";
import { demoArticles } from "@/content/demo-articles";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { TOPICS, getPublicArticle, listPublicArticles, redirectFor, type ArticleCard, type ArticleView, type Topic } from "./articles";

export const isTopic = (v: unknown): v is Topic => typeof v === "string" && (TOPICS as readonly string[]).includes(v);

export type ArticleList = { articles: ArticleCard[]; demo: boolean; unavailable: boolean };

/** Published articles, newest first. Demo articles only when no database is connected and demo is allowed (D-033). */
export async function loadArticles(opts: { limit?: number; topic?: Topic | null } = {}): Promise<ArticleList> {
  if (databaseConfigured()) {
    try {
      return { articles: await listPublicArticles(opts), demo: false, unavailable: false };
    } catch (error) {
      console.error("insights list failed", (error as { code?: string }).code ?? "unknown");
      return { articles: [], demo: false, unavailable: true };
    }
  }
  if (demoAllowed()) {
    const list = demoArticles.filter((a) => !opts.topic || a.topic === opts.topic).slice(0, opts.limit ?? 24);
    return { articles: list, demo: true, unavailable: false };
  }
  return { articles: [], demo: false, unavailable: true };
}

export type ArticleLookup = { kind: "article"; article: ArticleView; demo: boolean } | { kind: "redirect"; to: string } | { kind: "missing" };

export async function loadArticle(slug: string): Promise<ArticleLookup> {
  if (databaseConfigured()) {
    const article = await getPublicArticle(slug);
    if (article) return { kind: "article", article, demo: false };
    const to = await redirectFor(`/insights/${slug}`);
    return to ? { kind: "redirect", to } : { kind: "missing" };
  }
  const demo = demoAllowed() ? demoArticles.find((a) => a.slug === slug) : undefined;
  return demo ? { kind: "article", article: demo, demo: true } : { kind: "missing" };
}
