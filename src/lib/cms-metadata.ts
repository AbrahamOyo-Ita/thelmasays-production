import type { Metadata } from "next";
import { defaultSeo } from "@/content/cms-defaults";
import { pageTemplates, type PageKey } from "@/domain/cms/pages";
import { loadPage } from "@/domain/cms/public";
import { pageMetadata } from "./seo";

/** WEB-007: CMS title and description over the code defaults, field by field. */
export function mergeSeo(key: PageKey, seo: { title?: string; description?: string }) {
  const d = defaultSeo[key];
  return { title: seo.title?.trim() || d.title, description: seo.description?.trim() || d.description, noindex: d.noindex };
}

export async function cmsMetadata(key: PageKey): Promise<Metadata> {
  const { seo } = await loadPage(key);
  const merged = mergeSeo(key, seo);
  return pageMetadata({ ...merged, path: pageTemplates[key].path });
}
