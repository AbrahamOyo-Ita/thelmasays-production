import { sniffReceipt } from "./receipt-file";

/** Article covers: JPG, PNG or WebP up to 4 MB, recognised by their first bytes. */
export const COVER_MAX_BYTES = 4 * 1024 * 1024;
export const COVER_PATH = /^articles\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
export const PAGE_IMAGE_PATH = /^(?:articles\/[0-9a-f-]{36}\.(?:jpg|png|webp)|library\/[0-9a-f-]{36}\.(?:jpg|png|webp|avif))$/;
export const LIBRARY_PATH = /^library\/[0-9a-f-]{36}\.(?:jpg|png|webp|avif|mp4|webm)$/;

export function checkCover(b: Uint8Array): { ok: true; ext: "jpg" | "png" | "webp"; type: string } | { ok: false; message: string } {
  if (b.byteLength === 0) return { ok: false, message: "Choose an image." };
  if (b.byteLength > COVER_MAX_BYTES) return { ok: false, message: "That image is over 4 MB. Export it smaller, around 2000 pixels wide." };
  const kind = sniffReceipt(b);
  if (!kind || kind.ext === "pdf") return { ok: false, message: "Use a JPG, PNG or WebP image." };
  return { ok: true, ext: kind.ext, type: kind.type };
}

export const mediaUrl = (path: string) => `/api/media/${path}`;
