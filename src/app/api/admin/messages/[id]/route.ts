import { NextResponse } from "next/server";
import { staffSend, staffThread } from "@/domain/crm/messages";
import { readSendForm } from "@/domain/crm/chat-send-form";
import { kickNotifications } from "@/domain/ntf/kick";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom, requireSameOrigin } from "@/lib/http";
import { getFileStore } from "@/lib/storage";
import { staffForMessages } from "../staff";

const UUID = /^[0-9a-f-]{36}$/i;
type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/messages/:id?after=ISO&read=1 (D-078): one chat, polled while it is open. */
export async function GET(request: Request, { params }: Ctx) {
  const requestId = requestIdFrom(request);
  try {
    const { id } = await params;
    if (!UUID.test(id)) throw new DomainError("NOT_FOUND", "Conversation not found.");
    const { actor } = await staffForMessages();
    const url = new URL(request.url);
    const afterRaw = url.searchParams.get("after");
    const after = afterRaw ? new Date(afterRaw) : null;
    if (after && Number.isNaN(after.getTime())) throw new DomainError("VALIDATION_FAILED", "Check the time.");
    const thread = await staffThread(actor, id, after, url.searchParams.get("read") === "1");
    return NextResponse.json(thread, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

/** POST /api/admin/messages/:id (D-078): a staff reply, multipart: text, photo, document or voice note. */
export async function POST(request: Request, { params }: Ctx) {
  const requestId = requestIdFrom(request);
  try {
    requireSameOrigin(request);
    const { id } = await params;
    if (!UUID.test(id)) throw new DomainError("NOT_FOUND", "Conversation not found.");
    const { actor, name } = await staffForMessages();
    const input = await readSendForm(request);
    const store = input.file ? getFileStore() : null;
    if (input.file && !store) throw new DomainError("SERVICE_UNAVAILABLE", "File storage is not connected yet. Send a text message instead.");
    const message = await staffSend(actor, id, input, (p, b, t) => store!.put(p, b, t), name);
    kickNotifications();
    return NextResponse.json(message, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
