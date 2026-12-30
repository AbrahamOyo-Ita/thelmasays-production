/**
 * D-078: what a chat can carry, like WhatsApp: photos, documents and voice notes. A file is recognised by its first
 * bytes, never by its name or the browser's type, so a renamed program cannot pass as a photo.
 */
// 5 MB: hosting platforms cap one request at about 6 MB (Netlify), and photos are resized on the phone first.
export const CHAT_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const VOICE_MAX_SECONDS = 600;

export type ChatFileKind = "image" | "document" | "voice";
export type ChatFile = { kind: ChatFileKind; ext: string; type: string };

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** Office files are zip archives: the folder names inside say which one it is. */
function officeKind(b: Uint8Array): ChatFile | null {
  const text = new TextDecoder("latin1").decode(b.subarray(0, Math.min(b.byteLength, 2_000_000)));
  if (!text.includes("[Content_Types].xml")) return null;
  if (text.includes("word/")) return { kind: "document", ext: "docx", type: DOCX };
  if (text.includes("xl/")) return { kind: "document", ext: "xlsx", type: XLSX };
  if (text.includes("ppt/")) return { kind: "document", ext: "pptx", type: PPTX };
  return null;
}

export function sniffChatFile(b: Uint8Array): ChatFile | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return { kind: "image", ext: "jpg", type: "image/jpeg" };
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { kind: "image", ext: "png", type: "image/png" };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { kind: "image", ext: "webp", type: "image/webp" };
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return { kind: "document", ext: "pdf", type: "application/pdf" };
  if (at(0, 0x50, 0x4b, 0x03, 0x04)) return officeKind(b);
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return { kind: "voice", ext: "webm", type: "audio/webm" };
  if (at(0, 0x4f, 0x67, 0x67, 0x53)) return { kind: "voice", ext: "ogg", type: "audio/ogg" };
  if (at(4, 0x66, 0x74, 0x79, 0x70)) return { kind: "voice", ext: "m4a", type: "audio/mp4" };
  return null;
}

export type ChatFileCheck = { ok: true; file: ChatFile } | { ok: false; message: string };

/** The visitor or staff member said what they were sending; the bytes must agree. */
export function checkChatFile(b: Uint8Array, expected: ChatFileKind): ChatFileCheck {
  if (b.byteLength === 0) return { ok: false, message: "That file is empty. Choose another one." };
  if (b.byteLength > CHAT_FILE_MAX_BYTES) return { ok: false, message: "That file is over 5 MB. Send a smaller copy." };
  const file = sniffChatFile(b);
  if (!file || file.kind !== expected) {
    const what = { image: "a JPG, PNG or WebP photo", document: "a PDF, Word, Excel or PowerPoint file", voice: "a voice note" }[expected];
    return { ok: false, message: `That file could not be sent. Send ${what}.` };
  }
  return { ok: true, file };
}

/** A safe display name: no folders, no control characters, at most 120 characters, and the real extension. */
export function cleanFileName(name: string, ext: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const stem = base.replace(/[\u0000-\u001f\u007f"<>|*?:]/g, "").replace(/\.[^.]*$/, "").trim().slice(0, 100);
  return `${stem || "file"}.${ext}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
