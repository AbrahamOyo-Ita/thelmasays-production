/** Client-safe validation before a file crosses the network. The database repeats these limits. */
export const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

export function checkMediaUpload(input: { kind: "image" | "video"; mime: string; bytes: number }): string | null {
  if (!(input.kind === "image" ? IMAGE_TYPES : VIDEO_TYPES)[input.mime]) {
    return input.kind === "image" ? "Use a JPG, PNG, WebP or AVIF image." : "Use an MP4 or WebM video.";
  }
  if (!Number.isSafeInteger(input.bytes) || input.bytes <= 0) return "That file is empty.";
  if (input.bytes > (input.kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES)) {
    return input.kind === "image" ? "Images must be 15 MB or smaller." : "Videos must be 200 MB or smaller.";
  }
  return null;
}
