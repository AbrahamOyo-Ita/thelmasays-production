"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getActor } from "@/lib/auth/actor";
import { DomainError, fromDatabaseError, type ErrorCode } from "@/lib/db/errors";
import { cmsTag, MEDIA_TAG } from "@/domain/cms/public";
import * as cms from "@/domain/cms/service";
import type { MediaItem } from "@/domain/cms/media-types";

/**
 * Content server actions. The server re-validates everything (the editor's checks are a convenience) and
 * permissions are enforced again inside Postgres (FND-AUTH-03).
 */

export type ActionError = { code: ErrorCode; message: string; fields?: Record<string, string> };
export type Result<T> = { ok: true; data: T } | { ok: false; error: ActionError };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    const e = error instanceof DomainError ? error : fromDatabaseError(error);
    if (e.code === "INTERNAL") console.error("[content action]", error);
    return { ok: false, error: { code: e.code, message: e.message, ...(e.fields ? { fields: e.fields } : {}) } };
  }
}

/** Publish makes the change visible on the very next visit (WEB-014). */
function refreshPublic(key: string) {
  revalidateTag(cmsTag(key), { expire: 0 });
  if (key === "site") revalidatePath("/", "layout");
}

export async function saveDraftAction(key: string, document: unknown, seo: unknown, version: number) {
  return run(async () => cms.saveEntry(await getActor(), key, document, seo, version));
}

export async function transitionAction(key: string, to: cms.EntryStatus, scheduledFor?: string | null, reason?: string) {
  return run(async () => {
    const status = await cms.transitionEntry(await getActor(), key, to, scheduledFor, reason);
    if (to === "published" || to === "archived") refreshPublic(key);
    revalidatePath("/admin/content");
    return { status };
  });
}

/** Save the latest edits, then move: the button the editor pressed always acts on what they see. */
export async function saveAndTransitionAction(key: string, document: unknown, seo: unknown, version: number, to: cms.EntryStatus, scheduledFor?: string | null) {
  return run(async () => {
    const actor = await getActor();
    const saved = await cms.saveEntry(actor, key, document, seo, version);
    const status = await cms.transitionEntry(actor, key, to, scheduledFor);
    if (to === "published") refreshPublic(key);
    revalidatePath("/admin/content");
    return { version: saved.version, status };
  });
}

export async function restoreRevisionAction(key: string, revisionId: string, version: number) {
  return run(async () => cms.restoreRevision(await getActor(), key, revisionId, version));
}

// ---------------------------------------------------------------- media

export async function listMediaAction(filter: cms.MediaFilter) {
  return run(async () => cms.listMedia(await getActor(), filter));
}

export async function startUploadAction(input: { kind: "image" | "video"; title: string; fileName: string; mime: string; bytes: number }) {
  return run(async () => cms.startUpload(await getActor(), input));
}

export async function finishUploadAction(id: string, input: { width: number | null; height: number | null; alt: string | null }) {
  return run(async () => {
    const r = await cms.finishUpload(await getActor(), id, input);
    revalidatePath("/admin/content/media");
    return r;
  });
}

export async function addEmbedAction(input: { url: string; title?: string }) {
  return run(async () => {
    const r = await cms.addEmbed(await getActor(), input);
    revalidatePath("/admin/content/media");
    return r;
  });
}

export async function getMediaItemAction(id: string): Promise<Result<MediaItem>> {
  return run(async () => (await cms.getMedia(await getActor(), id)).item);
}

export async function updateMediaAction(id: string, input: { title: string; alt: string; caption: string; credit: string; orientation: string; posterId: string | null }) {
  return run(async () => {
    await cms.updateMedia(await getActor(), id, input);
    // Live pages show the new title, alt text or poster at once.
    revalidateTag(MEDIA_TAG, { expire: 0 });
    revalidatePath(`/admin/content/media/${id}`);
    return { id };
  });
}

export async function setMediaArchivedAction(id: string, archived: boolean) {
  return run(async () => {
    await cms.setMediaArchived(await getActor(), id, archived);
    revalidateTag(MEDIA_TAG, { expire: 0 });
    revalidatePath("/admin/content/media");
    return { id };
  });
}
