import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { DomainError } from "@/lib/db/errors";

/**
 * WEB-010 / D-025: media files live in the Supabase Storage bucket `media` (public read). The browser uploads
 * straight to a short-lived signed URL, so large videos never pass through our server.
 * D-028: in development without Supabase, a local disk driver stands in. It refuses to run in production.
 */

export const BUCKET = "media";

export type UploadTarget = { url: string; headers: Record<string, string> };

export interface MediaStorage {
  readonly name: "supabase" | "local";
  uploadTarget(path: string, mime: string): Promise<UploadTarget>;
  /** Size in bytes if the object exists. */
  stat(path: string): Promise<number | null>;
  publicUrl(path: string): string;
}

function supabaseStorage(url: string, serviceKey: string): MediaStorage {
  const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const bucket = client.storage.from(BUCKET);
  return {
    name: "supabase",
    async uploadTarget(path, mime) {
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (error || !data) throw new DomainError("SERVICE_UNAVAILABLE", "Uploads are not available right now. Try again in a minute.");
      return { url: data.signedUrl, headers: { "content-type": mime, "x-upsert": "false", "cache-control": "max-age=31536000" } };
    },
    async stat(path) {
      const { data, error } = await bucket.info(path);
      if (error || !data) return null;
      return typeof data.size === "number" ? data.size : 0;
    },
    publicUrl(path) {
      return bucket.getPublicUrl(path).data.publicUrl;
    },
  };
}

// ---------------------------------------------------------------- local driver (development only)

const LOCAL_ROOT = resolve(process.cwd(), ".data/media");
const g = globalThis as { __cmsLocalSecret?: Buffer };
const localSecret = () => (g.__cmsLocalSecret ??= randomBytes(32));

export function localPath(path: string): string {
  const full = resolve(LOCAL_ROOT, path);
  if (!full.startsWith(LOCAL_ROOT + "/")) throw new DomainError("VALIDATION_FAILED", "Invalid file path.");
  return full;
}

export function signLocal(path: string, expires: number): string {
  return createHmac("sha256", localSecret()).update(`${path}\n${expires}`).digest("base64url");
}

export function verifyLocal(path: string, expires: number, sig: string): boolean {
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const a = Buffer.from(signLocal(path, expires));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function writeLocal(path: string, body: ArrayBuffer): Promise<void> {
  const full = localPath(path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, Buffer.from(body));
}

function localStorage(): MediaStorage {
  return {
    name: "local",
    async uploadTarget(path, mime) {
      const expires = Date.now() + 15 * 60_000;
      const q = new URLSearchParams({ path, expires: String(expires), sig: signLocal(path, expires) });
      return { url: `/api/uploads/local?${q}`, headers: { "content-type": mime } };
    },
    async stat(path) {
      try {
        return (await stat(localPath(path))).size;
      } catch {
        return null;
      }
    },
    publicUrl(path) {
      return `/api/media/${path}`;
    },
  };
}

export function localStorageAllowed(): boolean {
  return process.env.NODE_ENV !== "production" && !process.env.SUPABASE_SERVICE_ROLE_KEY;
}

let cached: MediaStorage | null | undefined;

/** The configured storage, or null when uploads are not set up (embeds still work). */
export function mediaStorage(): MediaStorage | null {
  if (cached !== undefined) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  cached = url && key ? supabaseStorage(url, key) : localStorageAllowed() ? localStorage() : null;
  return cached;
}

/** Public URL for a stored path, without creating a client (render path). */
export function publicMediaUrl(path: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (url && !localStorageAllowed()) return `${url.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
  return `/api/media/${path}`;
}
