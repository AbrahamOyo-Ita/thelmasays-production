"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { addVideoLink, finishMediaUpload, setFeatured, setMediaArchived, startMediaUpload, updateMedia } from "@/domain/cms/media-library";
import { getStaffSession } from "@/lib/auth/staff";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; message: string };
const fail = (error: unknown): Result<never> => ({ ok: false, message: error instanceof z.ZodError ? "Check the media details and try again." : fromDatabaseError(error).message });

async function actor() {
  const session = await getStaffSession();
  if (session.mode !== "live") throw new DomainError("UNAUTHENTICATED", "Sign in as a content editor to manage media.");
  return session.actor;
}

export async function addVideoAction(input: { url: string; title: string }): Promise<Result<{ id: string }>> {
  try {
    const d = z.object({ url: z.string().trim().min(1).max(1000), title: z.string().trim().max(140) }).parse(input);
    const id = await addVideoLink(await actor(), d);
    revalidatePath("/admin/content/media");
    return { ok: true, data: { id } };
  } catch (error) { return fail(error); }
}

export async function startUploadAction(input: { kind: "image" | "video"; title: string; mime: string; bytes: number }): Promise<Result<{ id: string; url: string }>> {
  try {
    const d = z.object({ kind: z.enum(["image", "video"]), title: z.string().trim().min(1).max(140), mime: z.string().max(50), bytes: z.number().int().positive() }).parse(input);
    const { id, url } = await startMediaUpload(await actor(), d);
    return { ok: true, data: { id, url } };
  } catch (error) { return fail(error); }
}

export async function finishUploadAction(id: string, alt: string): Promise<Result<{ id: string }>> {
  try {
    const mediaId = z.uuid().parse(id);
    await finishMediaUpload(await actor(), mediaId, z.string().trim().max(300).parse(alt));
    revalidatePath("/admin/content/media");
    return { ok: true, data: { id: mediaId } };
  } catch (error) { return fail(error); }
}

export async function updateMediaAction(id: string, input: { title: string; alt: string; caption: string; credit: string; posterId: string | null }): Promise<Result> {
  try {
    const mediaId = z.uuid().parse(id);
    const d = z.object({ title: z.string().trim().min(1).max(140), alt: z.string().trim().max(300),
      caption: z.string().trim().max(300), credit: z.string().trim().max(120), posterId: z.uuid().nullable() }).parse(input);
    await updateMedia(await actor(), mediaId, d);
    revalidatePath("/admin/content/media");
    revalidatePath(`/admin/content/media/${mediaId}`);
    return { ok: true, data: undefined };
  } catch (error) { return fail(error); }
}

export async function archiveMediaAction(id: string, archived: boolean): Promise<Result> {
  try {
    const mediaId = z.uuid().parse(id);
    await setMediaArchived(await actor(), mediaId, archived);
    revalidatePath("/admin/content/media");
    revalidatePath(`/admin/content/media/${mediaId}`);
    return { ok: true, data: undefined };
  } catch (error) { return fail(error); }
}

export async function featureVideoAction(id: string, featured: boolean): Promise<Result> {
  try {
    const mediaId = z.uuid().parse(id);
    await setFeatured(await actor(), mediaId, featured);
    revalidatePath("/");
    revalidatePath(`/admin/content/media/${mediaId}`);
    return { ok: true, data: undefined };
  } catch (error) { return fail(error); }
}
