import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

/** WEB-009: Sprint 0 lists indexable static routes. Week 2 generates this from published CMS records. */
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
  { path: "/contact", priority: 0.5, freq: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return routes.map((r) => ({
    url: absoluteUrl(r.path),
    lastModified: now,
    changeFrequency: r.freq,
    priority: r.priority,
    alternates: { languages: { "en-NG": absoluteUrl(r.path) } },
  }));
}
