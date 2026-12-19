import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { canWriteContent } from "@/domain/cms/articles";
import { getStaffSession } from "@/lib/auth/staff";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { checkCover, COVER_MAX_BYTES, mediaUrl } from "@/lib/media-file";
import { getMediaStore } from "@/lib/storage";

/** POST /api/media/upload (WEB-010): an article cover. Content staff only. Multipart field `file`. Returns { path, url }. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const s = await getStaffSession();
    if (s.mode === "live") {
      if (!(await canWriteContent(s.actor))) throw new DomainError("FORBIDDEN", "You need content rights to upload images.");
    } else if (s.mode !== "demo") {
      throw new DomainError("UNAUTHENTICATED", "Sign in with a staff account first.");
    }
    if (Number(request.headers.get("content-length") ?? 0) > COVER_MAX_BYTES + 64 * 1024) {
      throw new DomainError("VALIDATION_FAILED", "That image is over 4 MB. Export it smaller, around 2000 pixels wide.");
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new DomainError("VALIDATION_FAILED", "Choose an image.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkCover(bytes);
    if (!check.ok) throw new DomainError("VALIDATION_FAILED", check.message);
    const store = getMediaStore();
    if (!store) throw new DomainError("SERVICE_UNAVAILABLE", "Image storage is not connected yet.");
    const path = `articles/${randomUUID()}.${check.ext}`;
    await store.put(path, bytes, check.type);
    return NextResponse.json({ path, url: mediaUrl(path) }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
