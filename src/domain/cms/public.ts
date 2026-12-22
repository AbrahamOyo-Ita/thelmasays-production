import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { defaultPages, defaultSettings } from "@/content/cms-defaults";
import { mediaInPage, readPage, readSeo, readSettings, type PageDocument, type PageKey, type Seo, type SiteSettings } from "./pages";
import { collectMedia } from "./fields";
import { settingsSpecs } from "./pages";
import { resolveBuiltins, resolveMediaRows, type MediaRow } from "./resolve";
import type { MediaMap } from "./media-types";

/**
 * WEB-014: published content for public pages. Reads are cached and tagged; publishing revalidates the tag.
 * With no database (Sprint 0, CI, Lighthouse) or on a read error, the code defaults render (D-026).
 */

export const cmsTag = (key: string) => `cms:${key}`;
export const MEDIA_TAG = "cms:media";

type Published = { document: unknown; seo: unknown } | null;

function readPublished(key: string): Promise<Published> {
  return unstable_cache(
    async (): Promise<Published> => {
      if (!databaseConfigured()) return null;
      return withTx({ kind: "anon" }, async (tx) => {
        const { rows } = await tx.query<{ document: unknown; seo: unknown }>("select document, seo from cms.fn_published($1)", [key]);
        return rows[0] ?? null;
      });
    },
    ["cms-published", key],
    { tags: [cmsTag(key)] },
  )();
}

async function safePublished(key: string): Promise<Published> {
  try {
    return await readPublished(key);
  } catch (error) {
    console.error(`[cms] could not read ${key}; rendering defaults`, error);
    return null;
  }
}

function readMediaRows(ids: string[]): Promise<{ rows: MediaRow[]; posters: MediaRow[] }> {
  return unstable_cache(
    async () => {
      if (!databaseConfigured() || !ids.length) return { rows: [], posters: [] };
      return withTx({ kind: "anon" }, async (tx) => {
        const { rows } = await tx.query<MediaRow>("select * from cms.fn_media_for_render($1::uuid[])", [ids]);
        const posterIds = rows.map((r) => r.poster_id).filter((x): x is string => Boolean(x));
        const posters = posterIds.length ? (await tx.query<MediaRow>("select * from cms.fn_media_for_render($1::uuid[])", [posterIds])).rows : [];
        return { rows, posters };
      });
    },
    ["cms-media", ...ids],
    { tags: [MEDIA_TAG] },
  )();
}

export async function resolveMedia(refs: string[]): Promise<MediaMap> {
  const builtins = refs.filter((r) => r.startsWith("builtin:"));
  const ids = [...new Set(refs.filter((r) => !r.startsWith("builtin:")))].sort();
  let library: MediaMap = {};
  try {
    const { rows, posters } = await readMediaRows(ids);
    library = resolveMediaRows(rows, new Map(posters.map((p) => [p.id, p])));
  } catch (error) {
    console.error("[cms] could not read media", error);
  }
  return { ...resolveBuiltins(builtins), ...library };
}

export type LoadedPage = { doc: PageDocument; seo: Seo; media: MediaMap };

export const loadPage = cache(async function loadPage(key: PageKey): Promise<LoadedPage> {
  const published = await safePublished(key);
  const fallback = defaultPages[key];
  const doc = published ? readPage(key, published.document, fallback, (m) => console.warn(`[cms] ${m}`)) : fallback;
  const seo = readSeo(published?.seo);
  return { doc, seo, media: await resolveMedia(mediaInPage(doc, seo)) };
});

/** Preview: an already-loaded draft document, resolved the same way as a live page. */
export async function resolvePage(doc: PageDocument, seo: Seo): Promise<LoadedPage> {
  return { doc, seo, media: await resolveMedia(mediaInPage(doc, seo)) };
}

export const loadSettings = cache(async function loadSettings(): Promise<{ settings: SiteSettings; media: MediaMap }> {
  const published = await safePublished("site");
  const settings = published ? readSettings(published.document, defaultSettings) : defaultSettings;
  const ids = new Set<string>();
  collectMedia(settingsSpecs, settings as Record<string, unknown>, ids);
  return { settings, media: await resolveMedia([...ids]) };
});
