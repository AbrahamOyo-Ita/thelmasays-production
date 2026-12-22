import "server-only";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { builtinKey, builtinMedia } from "./builtin-media";
import { providerPoster } from "./video-url";
import { publicMediaUrl } from "./storage";
import type { MediaMap, ResolvedMedia } from "./media-types";

/** Columns returned by cms.fn_media_for_render and the admin queries. */
export type MediaRow = {
  id: string;
  kind: "image" | "video";
  source: "upload" | "youtube" | "tiktok" | "facebook";
  title: string;
  alt_text: string | null;
  caption: string | null;
  credit: string | null;
  storage_path: string | null;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  external_id: string | null;
  external_url: string | null;
  orientation: "landscape" | "portrait" | "square";
  poster_id: string | null;
};

export function resolveMediaRows(rows: MediaRow[], posters: Map<string, MediaRow>): MediaMap {
  const out: MediaMap = {};
  for (const r of rows) {
    if (r.kind === "image" && r.storage_path) {
      out[r.id] = { kind: "image", src: publicMediaUrl(r.storage_path), alt: r.alt_text ?? "", width: r.width, height: r.height, caption: r.caption, credit: r.credit };
      continue;
    }
    const posterRow = r.poster_id ? posters.get(r.poster_id) : undefined;
    const poster = posterRow?.storage_path ? publicMediaUrl(posterRow.storage_path) : r.source !== "upload" && r.external_id ? providerPoster(r.source, r.external_id) : null;
    out[r.id] =
      r.source === "upload"
        ? { kind: "video", source: "upload", title: r.title, src: r.storage_path ? publicMediaUrl(r.storage_path) : undefined, mime: r.mime_type ?? undefined, poster, orientation: r.orientation, caption: r.caption }
        : { kind: "video", source: r.source, title: r.title, externalId: r.external_id ?? undefined, url: r.external_url ?? undefined, poster, orientation: r.orientation, caption: r.caption };
  }
  return out;
}

/** Built-in site assets. Image files that are not in /public yet resolve to nothing, so the artwork shows instead. */
export function resolveBuiltins(refs: string[]): MediaMap {
  const out: MediaMap = {};
  for (const ref of refs) {
    const key = builtinKey(ref);
    const b = key ? builtinMedia[key] : undefined;
    if (!b) continue;
    let m: ResolvedMedia | null = null;
    if (b.kind === "image") {
      if (existsSync(join(process.cwd(), "public", b.src))) m = { kind: "image", src: b.src, alt: b.alt, width: b.width, height: b.height, focus: b.focus };
    } else {
      m = { kind: "video", source: b.provider, title: b.title, externalId: b.id, url: b.url, poster: providerPoster(b.provider, b.id), orientation: b.orientation };
    }
    if (m) out[ref] = m;
  }
  return out;
}
