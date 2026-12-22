import { NextResponse } from "next/server";
import { localStorageAllowed, verifyLocal, writeLocal } from "@/domain/cms/storage";

/**
 * D-028: development-only stand-in for Supabase Storage signed uploads. Refuses in production and whenever
 * Supabase Storage is configured. The signed query string comes from a content.write server action.
 */
export async function PUT(request: Request) {
  if (!localStorageAllowed()) return new NextResponse(null, { status: 404 });
  const u = new URL(request.url);
  const path = u.searchParams.get("path") ?? "";
  const expires = Number(u.searchParams.get("expires"));
  const sig = u.searchParams.get("sig") ?? "";
  if (!/^(images|videos)\/[a-z0-9/._-]+$/.test(path) || !verifyLocal(path, expires, sig)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "This upload link is not valid. Start the upload again." } }, { status: 403 });
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > 200 * 1024 * 1024) return NextResponse.json({ error: { code: "VALIDATION_FAILED", message: "File too large." } }, { status: 413 });
  await writeLocal(path, body);
  return NextResponse.json({ path });
}
