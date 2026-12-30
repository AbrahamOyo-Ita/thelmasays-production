import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { CHAT_COOKIE, guestThread } from "@/domain/crm/messages";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom } from "@/lib/http";

/** GET /api/chat/thread?after=ISO&read=1 (D-078): the visitor's chat, polled every few seconds while the page is open. */
export async function GET(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const url = new URL(request.url);
    const afterRaw = url.searchParams.get("after");
    const after = afterRaw ? new Date(afterRaw) : null;
    if (after && Number.isNaN(after.getTime())) throw new DomainError("VALIDATION_FAILED", "Check the time.");
    const thread = await guestThread((await cookies()).get(CHAT_COOKIE)?.value, after, url.searchParams.get("read") === "1");
    if (!thread) throw new DomainError("NOT_FOUND", "This chat is not open on this device. Start a new chat from the contact page.");
    return NextResponse.json(thread, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
