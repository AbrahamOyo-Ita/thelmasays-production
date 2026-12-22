import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { localPath, localStorageAllowed } from "@/domain/cms/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", mp4: "video/mp4", webm: "video/webm" };

/** D-028: development-only public read for locally stored media, with range requests so videos can seek. */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!localStorageAllowed()) return new Response(null, { status: 404 });
  const rel = (await params).path.join("/");
  if (!/^(images|videos)\/[a-z0-9/._-]+$/.test(rel)) return new Response(null, { status: 404 });
  let full: string;
  let size: number;
  try {
    full = localPath(rel);
    size = (await stat(full)).size;
  } catch {
    return new Response(null, { status: 404 });
  }
  const type = TYPES[rel.split(".").pop() ?? ""] ?? "application/octet-stream";
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const stream = Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { "content-type": type, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes" } });
  }
  const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
  return new Response(stream, { headers: { "content-type": type, "content-length": String(size), "accept-ranges": "bytes", "cache-control": "public, max-age=3600" } });
}
