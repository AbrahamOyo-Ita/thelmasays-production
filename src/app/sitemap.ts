import type { MetadataRoute } from "next";
import { loadArticles } from "@/domain/cms/public-articles";
import { absoluteUrl } from "@/lib/site";

/** WEB-009: static routes plus every published article. Publishing refreshes it; otherwise hourly. */
export const revalidate = 3600;

const routes: { path: string; priority: number; freq: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { path: "/", priority: 1, freq: "weekly" },
  { path: "/about", priority: 0.9, freq: "monthly" },
  { path: "/work-with-thelma", priority: 0.9, freq: "monthly" },
  { path: "/services", priority: 0.8, freq: "monthly" },
  { path: "/services/crystal-clean", priority: 0.8, freq: "monthly" },
  { path: "/services/training", priority: 0.7, freq: "weekly" },
  { path: "/herhaven", priority: 0.7, freq: "weekly" },
  { path: "/herhaven/conference", priority: 0.7, freq: "weekly" },
  { path: "/services/crystal-clean/request", priority: 0.6, freq: "yearly" },
  { path: "/insights", priority: 0.7, freq: "weekly" },
  { path: "/contact", priority: 0.5, freq: "yearly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = routes.map((r) => ({
    url: absoluteUrl(r.path),
    lastModified: now,
    changeFrequency: r.freq,
    priority: r.priority,
    alternates: { languages: { "en-NG": absoluteUrl(r.path) } },
  }));
  // Demo articles are noindex, so they never enter the sitemap.
  const { articles, demo } = await loadArticles({ limit: 500 }).catch(() => ({ articles: [], demo: true }));
  if (demo) return pages;
  return [
    ...pages,
    ...articles.map((a) => ({
      url: absoluteUrl(`/insights/${a.slug}`),
      lastModified: a.publishedAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
      alternates: { languages: { "en-NG": absoluteUrl(`/insights/${a.slug}`) } },
    })),
  ];
}
