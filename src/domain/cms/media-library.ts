import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { UserActor } from "@/lib/auth/actor";
import { databaseConfigured, withTx, type Actor } from "@/lib/db/server";
import { DomainError } from "@/lib/db/errors";
import { parseVideoUrl, providerLabel, SHORT_LINK_HOSTS, type ParsedVideo } from "./video-url";
import type { ResolvedVideo } from "./media-types";
import { checkMediaUpload, IMAGE_TYPES, VIDEO_TYPES } from "./media-upload-check";

const ANON: Actor = { kind: "anon" };
const BUCKET = "public-media";

export type MediaItem = {
  id: string; kind: "image" | "video"; source: "upload" | "youtube" | "tiktok" | "facebook";
  status: "pending" | "ready" | "archived"; title: string; alt: string | null;
  caption: string | null; credit: string | null; path: string | null; mime: string | null;
  externalId: string | null; url: string | null; orientation: "landscape" | "portrait" | "square";
  posterId: string | null; createdAt: Date;
  posterPath?: string | null;
};
type Row = {
  id: string; kind: MediaItem["kind"]; source: MediaItem["source"]; status: MediaItem["status"];
  title: string; alt_text: string | null; caption: string | null; credit: string | null;
  storage_path: string | null; mime_type: string | null; external_id: string | null;
  external_url: string | null; orientation: MediaItem["orientation"]; poster_id: string | null; created_at: Date;
};
const fields = "id, kind, source, status, title, alt_text, caption, credit, storage_path, mime_type, external_id, external_url, orientation, poster_id, created_at";
const item = (r: Row): MediaItem => ({
  id: r.id, kind: r.kind, source: r.source, status: r.status, title: r.title, alt: r.alt_text,
  caption: r.caption, credit: r.credit, path: r.storage_path, mime: r.mime_type,
  externalId: r.external_id, url: r.external_url, orientation: r.orientation, posterId: r.poster_id, createdAt: r.created_at,
});

function bucket() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DomainError("SERVICE_UNAVAILABLE", "File storage is not connected yet. Paste a video link instead.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from(BUCKET);
}

export async function listMedia(actor: UserActor, filter: { kind?: "image" | "video"; q?: string; archived?: boolean } = {}): Promise<MediaItem[]> {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<Row>(
      `select ${fields} from cms.media where status = $1 and ($2::text is null or kind = $2)
       and ($3::text is null or title ilike '%' || $3 || '%' or alt_text ilike '%' || $3 || '%')
       order by created_at desc limit 300`,
      [filter.archived ? "archived" : "ready", filter.kind ?? null, filter.q?.trim().slice(0, 80) || null],
    );
    return rows.map(item);
  });
}

export async function getMedia(actor: UserActor, id: string): Promise<MediaItem | null> {
  return withTx(actor, async (tx) => {
    const r = (await tx.query<Row>(`select ${fields} from cms.media where id = $1`, [id])).rows[0];
    return r ? item(r) : null;
  });
}

export async function mediaUsage(actor: UserActor, id: string): Promise<{ id: string; slug: string; title: string; live: boolean; draft: boolean }[]> {
  return withTx(actor, async (tx) => {
    const m = (await tx.query<{ storage_path: string | null }>("select storage_path from cms.media where id = $1", [id])).rows[0];
    if (!m) return [];
    const rows = (await tx.query<{ id: string; slug: string; title: string; blocks: unknown; live: unknown }>("select id, slug, title, blocks, live from cms.pages order by title")).rows;
    const used = (v: unknown) => {
      const raw = JSON.stringify(v ?? "");
      return raw.includes(id) || Boolean(m.storage_path && raw.includes(m.storage_path));
    };
    return rows.flatMap((r) => {
      const draft = used(r.blocks);
      const live = used(r.live);
      return draft || live ? [{ id: r.id, slug: r.slug, title: r.title, live, draft }] : [];
    });
  });
}

/** Public lookup is narrowed by the database function: only ready media and safe fields. */
export async function publicMedia(id: string): Promise<MediaItem | null> {
  if (!databaseConfigured()) return null;
  const j = await withTx(ANON, async (tx) =>
    (await tx.query<{ j: {
      id: string; kind: MediaItem["kind"]; source: MediaItem["source"]; title: string; alt: string | null;
      caption: string | null; path: string | null; mime: string | null; externalId: string | null;
      url: string | null; orientation: MediaItem["orientation"]; posterPath: string | null;
    } | null }>("select cms.fn_public_media($1) as j", [id])).rows[0]?.j ?? null);
  if (!j) return null;
  return { id: j.id, kind: j.kind, source: j.source, status: "ready", title: j.title, alt: j.alt,
    caption: j.caption, credit: null, path: j.path, mime: j.mime, externalId: j.externalId,
    url: j.url, orientation: j.orientation, posterId: null, posterPath: j.posterPath, createdAt: new Date(0) };
}

export function videoForPlayer(m: MediaItem): ResolvedVideo | null {
  if (m.kind !== "video" || m.status !== "ready") return null;
  return { kind: "video", source: m.source, title: m.title, externalId: m.externalId ?? undefined,
    url: m.url ?? undefined, src: m.path ? publicMediaUrl(m.path) : undefined, mime: m.mime ?? undefined,
    poster: m.posterPath ? `/api/media/${m.posterPath}` : m.source === "youtube" && m.externalId ? `https://i.ytimg.com/vi/${m.externalId}/hqdefault.jpg` : null,
    orientation: m.orientation, caption: m.caption };
}

export function publicMediaUrl(path: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/${path}` : `/api/media/${path}`;
}

const RESOLVE_HOSTS = new Set<string>([...SHORT_LINK_HOSTS, "facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "www.tiktok.com", "tiktok.com", "m.tiktok.com"]);
async function resolveShareLink(url: string): Promise<string | null> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(current);
    if (u.protocol !== "https:" || !RESOLVE_HOSTS.has(u.hostname)) return null;
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(5000) }).catch(() => null);
    const next = res?.headers.get("location");
    if (!res || !next || res.status < 300 || res.status >= 400) return null;
    current = new URL(next, current).toString();
    if (parseVideoUrl(current).ok) return current;
  }
  return null;
}

export async function addVideoLink(actor: UserActor, input: { url: string; title: string }): Promise<string> {
  let parsed: ParsedVideo = parseVideoUrl(input.url);
  if (!parsed.ok && parsed.reason === "needs_resolve") {
    const full = await resolveShareLink(parsed.url);
    parsed = full ? parseVideoUrl(full) : { ok: false, reason: "invalid", message: "Open the video and copy its full link." };
  }
  if (!parsed.ok) throw new DomainError("VALIDATION_FAILED", parsed.reason === "needs_resolve" ? "Open the video and copy its full link." : parsed.message);
  const p = parsed;
  const title = input.title.trim() || `${providerLabel(p.provider)} video`;
  return withTx(actor, async (tx) =>
    (await tx.query<{ id: string }>("select cms.fn_media_embed($1, $2, $3, $4, $5) as id", [p.provider, p.id, p.url, title, p.orientation])).rows[0]!.id);
}

export async function startMediaUpload(actor: UserActor, input: { kind: "image" | "video"; title: string; mime: string; bytes: number }) {
  const error = checkMediaUpload(input);
  if (error) throw new DomainError("VALIDATION_FAILED", error);
  const path = `library/${randomUUID()}.${(input.kind === "image" ? IMAGE_TYPES : VIDEO_TYPES)[input.mime]}`;
  const id = await withTx(actor, async (tx) =>
    (await tx.query<{ id: string }>("select cms.fn_media_upload($1, $2, $3, $4, $5) as id", [input.kind, input.title, input.mime, input.bytes, path])).rows[0]!.id);
  const { data, error: storageError } = await bucket().createSignedUploadUrl(path);
  if (storageError || !data) throw new DomainError("SERVICE_UNAVAILABLE", "Could not start the upload. Try again.");
  return { id, path, url: data.signedUrl };
}

export async function finishMediaUpload(actor: UserActor, id: string, alt: string) {
  const m = await getMedia(actor, id);
  if (!m?.path || m.status !== "pending") throw new DomainError("NOT_FOUND", "That pending upload was not found.");
  const { data, error } = await bucket().info(m.path);
  if (error || !data) throw new DomainError("VALIDATION_FAILED", "The file did not finish uploading. Try again.");
  await withTx(actor, (tx) => tx.query("select cms.fn_media_ready($1, $2)", [id, alt]));
}

export async function updateMedia(actor: UserActor, id: string, input: { title: string; alt: string; caption: string; credit: string; posterId: string | null }) {
  await withTx(actor, (tx) => tx.query("select cms.fn_media_update($1, $2, $3, $4, $5, $6)", [id, input.title, input.alt, input.caption, input.credit, input.posterId]));
}

export async function setMediaArchived(actor: UserActor, id: string, archived: boolean) {
  await withTx(actor, (tx) => tx.query("select cms.fn_media_transition($1, $2::cms.media_status)", [id, archived ? "archived" : "ready"]));
}

export async function isFeatured(actor: UserActor, id: string): Promise<boolean> {
  return withTx(actor, async (tx) =>
    (await tx.query<{ yes: boolean }>("select exists(select 1 from cms.featured_videos where media_id = $1) as yes", [id])).rows[0]!.yes);
}

export async function setFeatured(actor: UserActor, id: string, featured: boolean) {
  await withTx(actor, (tx) => tx.query("select cms.fn_feature_video($1, $2)", [id, featured]));
}

export async function featuredVideos(): Promise<ResolvedVideo[]> {
  if (!databaseConfigured()) return [];
  try {
    const ids = await withTx(ANON, async (tx) =>
      (await tx.query<{ id: string }>("select cms.fn_featured_video_ids() as id")).rows.map((r) => r.id));
    const media = await Promise.all(ids.map(publicMedia));
    return media.flatMap((m) => {
      const v = m ? videoForPlayer(m) : null;
      return v ? [v] : [];
    });
  } catch {
    return [];
  }
}
