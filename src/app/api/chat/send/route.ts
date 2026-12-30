import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { CHAT_COOKIE, guestSend } from "@/domain/crm/messages";
import { readSendForm } from "@/domain/crm/chat-send-form";
import { kickNotifications } from "@/domain/ntf/kick";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom, requireSameOrigin } from "@/lib/http";
import { getFileStore } from "@/lib/storage";

/** POST /api/chat/send (D-078): one visitor message, multipart. The cookie says which chat; clientKey makes retries safe. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    requireSameOrigin(request);
    const token = (await cookies()).get(CHAT_COOKIE)?.value;
    const input = await readSendForm(request);
    const store = input.file ? getFileStore() : null;
    if (input.file && !store) throw new DomainError("SERVICE_UNAVAILABLE", "Files cannot be sent right now. Type your message instead.");
    const message = await guestSend(token, input, (p, b, t) => store!.put(p, b, t));
    kickNotifications();
    return NextResponse.json(message, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
