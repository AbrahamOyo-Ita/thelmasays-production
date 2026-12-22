import "server-only";
import { randomUUID } from "node:crypto";
import { withTx, type Actor, type Tx } from "@/lib/db/server";
import { DomainError } from "@/lib/db/errors";
import { defaultPages, defaultSettings } from "@/content/cms-defaults";
import { isPageKey, mediaInPage, readPage, readSeo, readSettings, seoSchema, settingsSchema, settingsSpecs, validatePage, type Issue, type PageDocument, type PageKey, type Seo, type SiteSettings } from "./pages";
import { collectMedia } from "./fields";
import { findUsage, type Placement, type UsageSource } from "./usage";
import { mediaStorage } from "./storage";
import { parseVideoUrl, providerLabel, SHORT_LINK_HOSTS, type ParsedVideo } from "./video-url";
import { resolveBuiltins, resolveMediaRows, type MediaRow } from "./resolve";
import { builtinKey, builtinMedia } from "./builtin-media";
import type { MediaIndex, MediaItem } from "./media-types";

/**
 * CMS domain service (WEB-001..004, WEB-010, WEB-015). Every call runs as the signed-in user, so RLS and the
 * permission checks inside the cms functions apply (D-021, FND-AUTH-03).
 */

export type EntryStatus = "draft" | "in_review" | "scheduled" | "published" | "archived";

export type EntrySummary = {
  id: string;
  key: string;
  kind: "page" | "settings";
  title: string;
  path: string | null;
  status: EntryStatus;
  version: number;
  hasChanges: boolean;
  isLive: boolean;
  liveNumber: number | null;
  livePublishedAt: string | null;
  draftUpdatedAt: string | null;
  draftUpdatedBy: string | null;
  scheduledFor: string | null;
};

type EntryRow = {
  id: string;
  key: string;
  kind: "page" | "settings";
  title: string;
  path: string | null;
  status: EntryStatus;
  draft: unknown;
  draft_seo: unknown;
  draft_version: number;
  draft_updated_at: Date | null;
  draft_updated_by: string | null;
  published_revision_id: string | null;
  scheduled_for: Date | null;
  live_document: unknown;
  live_seo: unknown;
  live_number: number | null;
  live_published_at: Date | null;
  live_source_version: number | null;
};

const ENTRY_SELECT = `
  select e.id, e.key, e.kind, e.title, e.path, e.status, e.draft, e.draft_seo, e.draft_version, e.draft_updated_at,
         e.draft_updated_by, e.published_revision_id, e.scheduled_for,
         r.document as live_document, r.seo as live_seo, r.number as live_number, r.published_at as live_published_at,
         r.source_version as live_source_version
  from cms.entries e left join cms.revisions r on r.id = e.published_revision_id`;

async function requireEditor(tx: Tx): Promise<{ canPublish: boolean }> {
  const { rows } = await tx.query<{ write: boolean; publish: boolean }>(
    "select core.auth_has_permission('content.write') as write, core.auth_has_permission('content.publish') as publish",
  );
  if (!rows[0]?.write) throw new DomainError("FORBIDDEN", "You do not have permission to edit site content.");
  return { canPublish: Boolean(rows[0].publish) };
}

async function names(tx: Tx, ids: (string | null)[]): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!list.length) return new Map();
  const { rows } = await tx.query<{ id: string; name: string }>("select id, name from cms.fn_editor_names($1::uuid[])", [list]);
  return new Map(rows.map((r) => [r.id, r.name]));
}

function summarise(r: EntryRow, who: Map<string, string>): EntrySummary {
  return {
    id: r.id,
    key: r.key,
    kind: r.kind,
    title: r.title,
    path: r.path,
    status: r.status,
    version: r.draft_version,
    hasChanges: r.draft !== null && (r.published_revision_id === null || r.draft_version !== r.live_source_version),
    isLive: r.published_revision_id !== null && r.status !== "archived",
    liveNumber: r.live_number,
    livePublishedAt: r.live_published_at?.toISOString() ?? null,
    draftUpdatedAt: r.draft_updated_at?.toISOString() ?? null,
    draftUpdatedBy: r.draft_updated_by ? (who.get(r.draft_updated_by) ?? "A teammate") : null,
    scheduledFor: r.scheduled_for?.toISOString() ?? null,
  };
}

function requireActor(actor: Actor) {
  if (actor.kind !== "user") throw new DomainError("UNAUTHENTICATED", "Sign in to edit site content.");
}

// ---------------------------------------------------------------- entries

export async function listEntries(actor: Actor): Promise<{ entries: EntrySummary[]; canPublish: boolean }> {
  requireActor(actor);
  return withTx(actor, async (tx) => {
    const { canPublish } = await requireEditor(tx);
    const { rows } = await tx.query<EntryRow>(`${ENTRY_SELECT} order by e.position`);
    const who = await names(tx, rows.map((r) => r.draft_updated_by));
    return { entries: rows.map((r) => summarise(r, who)), canPublish };
  });
}

export type PageEditorData = {
  entry: EntrySummary;
  canPublish: boolean;
  kind: "page";
  key: PageKey;
  document: PageDocument;
  seo: Seo;
  liveDocument: PageDocument | null;
};
export type SettingsEditorData = { entry: EntrySummary; canPublish: boolean; kind: "settings"; key: "site"; document: SiteSettings; seo: Seo; liveDocument: SiteSettings | null };

export async function getEntry(actor: Actor, key: string): Promise<PageEditorData | SettingsEditorData> {
  requireActor(actor);
  return withTx(actor, async (tx) => {
    const { canPublish } = await requireEditor(tx);
    const { rows } = await tx.query<EntryRow>(`${ENTRY_SELECT} where e.key = $1`, [key]);
    const r = rows[0];
    if (!r) throw new DomainError("NOT_FOUND", "That page was not found.");
    const who = await names(tx, [r.draft_updated_by]);
    const entry = summarise(r, who);
    const seo = readSeo(r.draft ? r.draft_seo : r.live_seo);
    if (r.kind === "settings") {
      const live = r.live_document ? readSettings(r.live_document, defaultSettings) : null;
      return { entry, canPublish, kind: "settings", key: "site", document: readSettings(r.draft ?? r.live_document, defaultSettings), seo, liveDocument: live };
    }
    if (!isPageKey(r.key)) throw new DomainError("NOT_FOUND", "That page was not found.");
    const fallback = defaultPages[r.key];
    const live = r.live_document ? readPage(r.key, r.live_document, fallback) : null;
    return { entry, canPublish, kind: "page", key: r.key, document: readPage(r.key, r.draft ?? r.live_document ?? fallback, fallback), seo, liveDocument: live };
  });
}

function issuesToFields(issues: Issue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues.slice(0, 50)) out[i.path.join(".") || "page"] ??= i.message;
  return out;
}

export async function saveEntry(actor: Actor, key: string, document: unknown, seo: unknown, version: number): Promise<{ version: number }> {
  requireActor(actor);
  let doc: unknown;
  if (key === "site") {
    const r = settingsSchema.safeParse(document);
    if (!r.success) throw new DomainError("VALIDATION_FAILED", "Some settings need fixing before they can be saved.", issuesToFields(r.error.issues.map((i) => ({ path: i.path.map(String), message: i.message }))));
    doc = r.data;
  } else if (isPageKey(key)) {
    const r = validatePage(key, document);
    if (!r.ok) throw new DomainError("VALIDATION_FAILED", "Some fields need fixing before this page can be saved.", issuesToFields(r.issues));
    doc = r.value;
  } else throw new DomainError("NOT_FOUND", "That page was not found.");
  const s = seoSchema.safeParse(seo ?? {});
  if (!s.success) throw new DomainError("VALIDATION_FAILED", "Check the search and sharing fields.", issuesToFields(s.error.issues.map((i) => ({ path: ["seo", ...i.path.map(String)], message: i.message }))));
  if (!Number.isInteger(version) || version < 0) throw new DomainError("VALIDATION_FAILED", "Reload the page and try again.");

  return withTx(actor, async (tx) => {
    await requireEditor(tx);
    // Images placed on a page must exist, be ready and have alt text (WEB-010).
    const ids = new Set<string>();
    if (key === "site") collectMedia(settingsSpecs, doc as Record<string, unknown>, ids);
    else for (const id of mediaInPage(doc as PageDocument, s.data)) ids.add(id);
    const libraryIds = [...ids].filter((id) => !id.startsWith("builtin:"));
    if (libraryIds.length) {
      const { rows } = await tx.query<{ id: string }>("select id from cms.media where id = any($1::uuid[]) and status = 'ready'", [libraryIds]);
      if (rows.length !== libraryIds.length) throw new DomainError("VALIDATION_FAILED", "One of the images or videos on this page was archived or is still uploading. Pick another one.");
    }
    const { rows } = await tx.query<{ v: number }>("select cms.fn_save_draft((select id from cms.entries where key = $1), $2, $3, $4) as v", [key, JSON.stringify(doc), JSON.stringify(s.data), version]);
    return { version: rows[0]!.v };
  });
}

export async function transitionEntry(actor: Actor, key: string, to: EntryStatus, scheduledFor?: string | null, reason?: string): Promise<EntryStatus> {
  requireActor(actor);
  const at = scheduledFor ? new Date(scheduledFor) : null;
  if (scheduledFor && Number.isNaN(at?.getTime())) throw new DomainError("VALIDATION_FAILED", "Pick a valid date and time.");
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ s: EntryStatus }>("select cms.fn_entry_transition((select id from cms.entries where key = $1), $2::cms.entry_status, $3, $4) as s", [
      key,
      to,
      at,
      reason ?? null,
    ]);
    return rows[0]!.s;
  });
}

export type RevisionSummary = { id: string; number: number; publishedAt: string; publishedBy: string; isLive: boolean };

export async function listRevisions(actor: Actor, key: string): Promise<RevisionSummary[]> {
  requireActor(actor);
  return withTx(actor, async (tx) => {
    await requireEditor(tx);
    const { rows } = await tx.query<{ id: string; number: number; published_at: Date; published_by: string | null; live: boolean }>(
      `select r.id, r.number, r.published_at, r.published_by, (e.published_revision_id = r.id and e.status <> 'archived') as live
       from cms.revisions r join cms.entries e on e.id = r.entry_id where e.key = $1 order by r.number desc limit 100`,
      [key],
    );
    const who = await names(tx, rows.map((r) => r.published_by));
    return rows.map((r) => ({
      id: r.id,
      number: r.number,
      publishedAt: r.published_at.toISOString(),
      publishedBy: r.published_by ? (who.get(r.published_by) ?? "A teammate") : "Scheduled publish",
      isLive: r.live,
    }));
  });
}

export async function restoreRevision(actor: Actor, key: string, revisionId: string, version: number): Promise<{ version: number }> {
  requireActor(actor);
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ v: number }>("select cms.fn_restore_revision((select id from cms.entries where key = $1), $2, $3) as v", [key, revisionId, version]);
    return { version: rows[0]!.v };
  });
}

/** WEB-003: the draft for preview. Same permission as editing; anyone else gets NOT_FOUND. */
export async function getPreview(actor: Actor, key: PageKey): Promise<{ document: PageDocument; seo: Seo }> {
  if (actor.kind !== "user") throw new DomainError("NOT_FOUND", "Not found.");
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ write: boolean }>("select core.auth_has_permission('content.write') as write");
    if (!rows[0]?.write) throw new DomainError("NOT_FOUND", "Not found.");
    const e = await tx.query<{ draft: unknown; draft_seo: unknown; live_document: unknown; live_seo: unknown }>(`${ENTRY_SELECT} where e.key = $1`, [key]);
    const r = e.rows[0];
    const fallback = defaultPages[key];
    return { document: readPage(key, r?.draft ?? r?.live_document ?? fallback, fallback), seo: readSeo(r?.draft ? r.draft_seo : r?.live_seo) };
  });
}

// ---------------------------------------------------------------- media

const MEDIA_COLUMNS = `m.id, m.kind, m.source, m.status, m.title, m.alt_text, m.caption, m.credit, m.storage_path, m.mime_type, m.bytes,
  m.width, m.height, m.external_id, m.external_url, m.orientation, m.poster_id, m.created_at`;

type MediaDbRow = MediaRow & { status: MediaItem["status"]; bytes: string | null; created_at: Date };

async function usageSources(tx: Tx): Promise<UsageSource[]> {
  const { rows } = await tx.query<EntryRow>(`${ENTRY_SELECT} order by e.position`);
  return rows.map((r) => ({ key: r.key, title: r.title, draft: r.draft, draftSeo: r.draft ? r.draft_seo : r.live_seo, live: r.status === "archived" ? null : r.live_document, liveSeo: r.live_seo }));
}

function countUsage(sources: UsageSource[]): Map<string, { live: number; draft: number }> {
  const out = new Map<string, { live: number; draft: number }>();
  const bump = (id: string, k: "live" | "draft") => {
    const c = out.get(id) ?? { live: 0, draft: 0 };
    c[k]++;
    out.set(id, c);
  };
  for (const s of sources) {
    const idsOf = (doc: unknown, seo: unknown) => {
      const set = new Set<string>();
      if (s.key === "site") {
        if (doc && typeof doc === "object") collectMedia(settingsSpecs, doc as Record<string, unknown>, set);
      } else if (isPageKey(s.key) && doc) for (const id of mediaInPage(readPage(s.key, doc, { blocks: [] }), readSeo(seo))) set.add(id);
      return set;
    };
    for (const id of idsOf(s.live, s.liveSeo)) bump(id, "live");
    for (const id of idsOf(s.draft ?? s.live, s.draftSeo)) bump(id, "draft");
  }
  return out;
}

function toItem(r: MediaDbRow, usage: Map<string, { live: number; draft: number }>, posters: Map<string, MediaRow>): MediaItem {
  const resolved = resolveMediaRows([r], posters)[r.id]!;
  return {
    id: r.id,
    kind: r.kind,
    source: r.source,
    status: r.status,
    title: r.title,
    altText: r.alt_text,
    caption: r.caption,
    credit: r.credit,
    storagePath: r.storage_path,
    mimeType: r.mime_type,
    bytes: r.bytes === null ? null : Number(r.bytes),
    width: r.width,
    height: r.height,
    externalId: r.external_id,
    externalUrl: r.external_url,
    orientation: r.orientation,
    posterId: r.poster_id,
    createdAt: r.created_at.toISOString(),
    preview: resolved,
    usage: usage.get(r.id) ?? { live: 0, draft: 0 },
  };
}

async function posterRows(tx: Tx, rows: MediaRow[]): Promise<Map<string, MediaRow>> {
  const ids = [...new Set(rows.map((r) => r.poster_id).filter((x): x is string => Boolean(x)))];
  if (!ids.length) return new Map();
  const { rows: p } = await tx.query<MediaRow>(`select ${MEDIA_COLUMNS} from cms.media m where m.id = any($1::uuid[])`, [ids]);
  return new Map(p.map((x) => [x.id, x]));
}

export type MediaFilter = { kind?: "image" | "video"; q?: string; archived?: boolean; unused?: boolean };

export async function listMedia(actor: Actor, filter: MediaFilter = {}): Promise<{ items: MediaItem[]; uploadsEnabled: boolean }> {
  requireActor(actor);
  return withTx(actor, async (tx) => {
    await requireEditor(tx);
    const { rows } = await tx.query<MediaDbRow>(
      `select ${MEDIA_COLUMNS} from cms.media m
       where m.status = $1 and ($2::cms.media_kind is null or m.kind = $2)
         and ($3::text is null or m.title ilike '%' || $3 || '%' or m.alt_text ilike '%' || $3 || '%')
       order by m.created_at desc limit 300`,
      [filter.archived ? "archived" : "ready", filter.kind ?? null, filter.q?.trim() || null],
    );
    const usage = countUsage(await usageSources(tx));
    const posters = await posterRows(tx, rows);
    let items = rows.map((r) => toItem(r, usage, posters));
    if (filter.unused) items = items.filter((i) => i.usage.live === 0 && i.usage.draft === 0);
    return { items, uploadsEnabled: mediaStorage() !== null };
  });
}

export async function getMedia(actor: Actor, id: string): Promise<{ item: MediaItem; placements: Placement[] }> {
  requireActor(actor);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new DomainError("NOT_FOUND", "That file was not found.");
  return withTx(actor, async (tx) => {
    await requireEditor(tx);
    const { rows } = await tx.query<MediaDbRow>(`select ${MEDIA_COLUMNS} from cms.media m where m.id = $1`, [id]);
    const r = rows[0];
    if (!r) throw new DomainError("NOT_FOUND", "That file was not found.");
    const sources = await usageSources(tx);
    const placements = findUsage(id, sources, settingsSpecs);
    const usage = new Map([[id, { live: placements.filter((p) => p.live).length, draft: placements.filter((p) => p.draft).length }]]);
    return { item: toItem(r, usage, await posterRows(tx, [r])), placements };
  });
}

export const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

/** WEB-010: same limits as cms.fn_create_upload, checked first so nothing is sent that would be refused. */
export function checkUpload(input: { kind: "image" | "video"; mime: string; bytes: number }): string | null {
  if (input.kind === "image") {
    if (!IMAGE_TYPES[input.mime]) return "Images must be JPEG, PNG, WebP or AVIF.";
    if (input.bytes > MAX_IMAGE_BYTES) return "Images must be 15 MB or smaller. Export a smaller copy and try again.";
  } else {
    if (!VIDEO_TYPES[input.mime]) return "Videos must be MP4 or WebM. On iPhone, export as Most Compatible, or upload to YouTube and paste the link.";
    if (input.bytes > MAX_VIDEO_BYTES) return "Videos must be 200 MB or smaller. Upload longer videos to YouTube and paste the link instead.";
  }
  if (!Number.isFinite(input.bytes) || input.bytes <= 0) return "That file is empty.";
  return null;
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "file"
  );
}

export async function startUpload(actor: Actor, input: { kind: "image" | "video"; title: string; fileName: string; mime: string; bytes: number }) {
  requireActor(actor);
  const problem = checkUpload(input);
  if (problem) throw new DomainError("VALIDATION_FAILED", problem, { file: problem });
  const storage = mediaStorage();
  if (!storage) throw new DomainError("SERVICE_UNAVAILABLE", "File uploads are not set up yet. Paste a YouTube, TikTok or Facebook link instead.");
  const ext = (input.kind === "image" ? IMAGE_TYPES : VIDEO_TYPES)[input.mime]!;
  const d = new Date();
  const path = `${input.kind}s/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID().slice(0, 8)}-${slug(input.fileName)}.${ext}`;
  const id = await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string }>("select cms.fn_create_upload($1, $2, $3, $4, $5) as id", [input.kind, input.title || input.fileName, input.mime, input.bytes, path]);
    return rows[0]!.id;
  });
  return { id, target: await storage.uploadTarget(path, input.mime) };
}

export async function finishUpload(actor: Actor, id: string, input: { width: number | null; height: number | null; alt: string | null }) {
  requireActor(actor);
  const storage = mediaStorage();
  if (!storage) throw new DomainError("SERVICE_UNAVAILABLE", "File uploads are not set up yet.");
  return withTx(actor, async (tx) => {
    await requireEditor(tx);
    const { rows } = await tx.query<{ storage_path: string | null; bytes: string | null }>("select storage_path, bytes from cms.media where id = $1", [id]);
    const r = rows[0];
    if (!r?.storage_path) throw new DomainError("NOT_FOUND", "That upload was not found.");
    const size = await storage.stat(r.storage_path);
    if (size === null) throw new DomainError("VALIDATION_FAILED", "The file did not finish uploading. Try again on a stronger connection.");
    const w = input.width && input.width > 0 && input.width < 20000 ? Math.round(input.width) : null;
    const h = input.height && input.height > 0 && input.height < 20000 ? Math.round(input.height) : null;
    await tx.query("select cms.fn_finish_upload($1, $2, $3, $4)", [id, w, h, input.alt]);
    return { id };
  });
}

const RESOLVE_HOSTS = new Set<string>([...SHORT_LINK_HOSTS, "facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "www.tiktok.com", "tiktok.com", "m.tiktok.com"]);

/** Follow share-link redirects (vm.tiktok.com, fb.watch, facebook.com/share) on the server, known hosts only. */
async function resolveShortLink(url: string): Promise<string | null> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(current);
    if (u.protocol !== "https:" || !RESOLVE_HOSTS.has(u.hostname)) return null;
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "user-agent": "Mozilla/5.0 (compatible; ThelmaSaysCMS/1.0)" } }).catch(() => null);
    const next = res?.headers.get("location");
    if (!res || !next || res.status < 300 || res.status >= 400) return hop === 0 ? null : current;
    current = new URL(next, current).toString();
    const parsed = parseVideoUrl(current);
    if (parsed.ok) return current;
  }
  return null;
}

async function fetchTitle(provider: "youtube" | "tiktok" | "facebook", url: string): Promise<string | null> {
  const endpoint = provider === "youtube" ? "https://www.youtube.com/oembed?format=json&url=" : provider === "tiktok" ? "https://www.tiktok.com/oembed?url=" : null;
  if (!endpoint) return null;
  try {
    const res = await fetch(endpoint + encodeURIComponent(url), { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: unknown };
    return typeof data.title === "string" && data.title.trim() ? data.title.trim().slice(0, 140) : null;
  } catch {
    return null;
  }
}

export async function addEmbed(actor: Actor, input: { url: string; title?: string }): Promise<{ id: string }> {
  requireActor(actor);
  let parsed: ParsedVideo = parseVideoUrl(input.url);
  if (!parsed.ok && parsed.reason === "needs_resolve") {
    const resolved = await resolveShortLink(parsed.url);
    parsed = resolved ? parseVideoUrl(resolved) : { ok: false, reason: "invalid", message: "We could not open that share link. Open the video and copy its full link instead." };
  }
  if (!parsed.ok) throw new DomainError("VALIDATION_FAILED", parsed.reason === "needs_resolve" ? "Open the video and copy its full link." : parsed.message, { url: parsed.reason === "needs_resolve" ? "Open the video and copy its full link." : parsed.message });
  const handle = /tiktok\.com\/(@[\w.-]{1,40})\//.exec(`${parsed.url} ${input.url}`)?.[1];
  const title = input.title?.trim() || (await fetchTitle(parsed.provider, parsed.url)) || `${providerLabel(parsed.provider)} video${handle ? ` by ${handle}` : ""}`;
  const p = parsed;
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string }>("select cms.fn_create_embed($1, $2, $3, $4, $5) as id", [p.provider, p.id, p.url, title, p.orientation]);
    return { id: rows[0]!.id };
  });
}

export async function updateMedia(actor: Actor, id: string, input: { title: string; alt: string; caption: string; credit: string; orientation: string; posterId: string | null }) {
  requireActor(actor);
  if (!["landscape", "portrait", "square"].includes(input.orientation)) throw new DomainError("VALIDATION_FAILED", "Pick a shape.");
  return withTx(actor, async (tx) => {
    await tx.query("select cms.fn_update_media($1, $2, $3, $4, $5, $6, $7)", [id, input.title, input.alt, input.caption, input.credit, input.orientation, input.posterId]);
  });
}

export async function setMediaArchived(actor: Actor, id: string, archived: boolean) {
  requireActor(actor);
  return withTx(actor, async (tx) => {
    await tx.query("select cms.fn_media_transition($1, $2::cms.media_status)", [id, archived ? "archived" : "ready"]);
  });
}

/** Media picker in the editor: ready items, newest first, with previews. */
export async function pickerMedia(actor: Actor, kind: "image" | "video" | "any", q?: string): Promise<MediaItem[]> {
  const { items } = await listMedia(actor, { kind: kind === "any" ? undefined : kind, q });
  return items;
}

/**
 * Titles and thumbnails for every media reference in an editor document, archived items included, so the
 * editor can say "Archived" instead of a blank box.
 */
export async function editorMedia(actor: Actor, refs: string[]): Promise<MediaIndex> {
  requireActor(actor);
  const out: MediaIndex = {};
  const builtins = resolveBuiltins(refs);
  for (const ref of refs) {
    const key = builtinKey(ref);
    const b = key ? builtinMedia[key] : undefined;
    if (b) out[ref] = { title: b.title, kind: b.kind, source: b.kind === "video" ? b.provider : "upload", preview: builtins[ref] ?? null, builtin: true };
  }
  const ids = refs.filter((r) => /^[0-9a-f-]{36}$/i.test(r));
  if (!ids.length) return out;
  return withTx(actor, async (tx) => {
    await requireEditor(tx);
    const { rows } = await tx.query<MediaDbRow>(`select ${MEDIA_COLUMNS} from cms.media m where m.id = any($1::uuid[])`, [ids]);
    const resolved = resolveMediaRows(rows, await posterRows(tx, rows));
    for (const r of rows) out[r.id] = { title: r.status === "archived" ? `${r.title} (archived)` : r.title, kind: r.kind, source: r.source, preview: resolved[r.id] ?? null };
    return out;
  });
}

export { readPage, readSettings };
