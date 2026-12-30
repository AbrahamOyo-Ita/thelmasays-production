import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { CHAT_COOKIE, guestFile, staffFile } from "@/domain/crm/messages";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { getFileStore } from "@/lib/storage";
import { staffForMessages } from "@/app/api/admin/messages/staff";

/**
 * GET /api/chat/files/:messageId (D-078): a chat photo, document or voice note. The visitor's cookie opens files in
 * their own chat; staff open files in chats their role may answer (RLS). Everyone else gets 404, never a hint.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFrom(request);
  try {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new DomainError("NOT_FOUND", "File not found.");
    const token = (await cookies()).get(CHAT_COOKIE)?.value;
    let file = token ? await guestFile(token, id) : null;
    if (!file) {
      const staff = await staffForMessages().catch(() => null);
      if (staff) file = await staffFile(staff.actor, id);
    }
    if (!file) throw new DomainError("NOT_FOUND", "File not found.");
    const store = getFileStore();
    if (!store) throw new DomainError("SERVICE_UNAVAILABLE", "Files are not available right now.");
    const download = file.type.startsWith("application/") ? (file.name ?? "document") : undefined;
    const headers = { "x-request-id": requestId, "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" };
    if (store.read) {
      const f = await store.read(file.path);
      if (!f) throw new DomainError("NOT_FOUND", "File not found.");
      const disposition = download ? `attachment; filename="${download.replace(/"/g, "")}"` : "inline";
      return new NextResponse(Buffer.from(f.bytes), { headers: { ...headers, "content-type": f.type, "content-disposition": disposition } });
    }
    // Storage serves the bytes: a one-hour signed link keeps the files off this server's CPU.
    return NextResponse.redirect(await store.signedUrl(file.path, 3600, download), { status: 302, headers });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
