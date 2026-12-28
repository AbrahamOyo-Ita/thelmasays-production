import { NextResponse } from "next/server";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { COVER_PATH, LIBRARY_PATH } from "@/lib/media-file";
import { getMediaStore } from "@/lib/storage";

/** GET /api/media/articles/<uuid>.<ext>: public article images. Names are random and never reused, so they cache for a year. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  const store = getMediaStore();
  if (!store || (!COVER_PATH.test(path) && !LIBRARY_PATH.test(path))) return new NextResponse("Not found", { status: 404 });
  if (LIBRARY_PATH.test(path)) {
    if (!databaseConfigured()) return new NextResponse("Not found", { status: 404 });
    const media = await withTx({ kind: "anon" }, async (tx) =>
      (await tx.query<{ j: { kind: string; mime: string } | null }>("select cms.fn_public_media_path($1) as j", [path])).rows[0]?.j ?? null);
    if (!media) return new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    if (media.kind === "video") {
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!base) return new NextResponse("Not found", { status: 404 });
      return NextResponse.redirect(`${base.replace(/\/$/, "")}/storage/v1/object/public/public-media/${path}`, {
        headers: { "cache-control": "public, max-age=60", "x-content-type-options": "nosniff" },
      });
    }
  }
  const file = await store.get(path).catch(() => null);
  if (!file || !/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new NextResponse(Buffer.from(file.bytes), {
    headers: {
      "content-type": file.type,
      "cache-control": COVER_PATH.test(path) ? "public, max-age=31536000, immutable" : "public, max-age=60",
      "content-security-policy": "default-src 'none'",
      "x-content-type-options": "nosniff",
    },
  });
}
