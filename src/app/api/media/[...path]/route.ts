import { NextResponse } from "next/server";
import { COVER_PATH } from "@/lib/media-file";
import { getMediaStore } from "@/lib/storage";

/** GET /api/media/articles/<uuid>.<ext>: public article images. Names are random and never reused, so they cache for a year. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  const store = getMediaStore();
  if (!COVER_PATH.test(path) || !store) return new NextResponse("Not found", { status: 404 });
  const file = await store.get(path).catch(() => null);
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new NextResponse(Buffer.from(file.bytes), {
    headers: {
      "content-type": file.type,
      "cache-control": "public, max-age=31536000, immutable",
      "content-security-policy": "default-src 'none'",
      "x-content-type-options": "nosniff",
    },
  });
}
