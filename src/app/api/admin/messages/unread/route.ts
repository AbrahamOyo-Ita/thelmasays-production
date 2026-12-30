import { NextResponse } from "next/server";
import { staffUnread } from "@/domain/crm/messages";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { staffForMessages } from "../staff";

/** GET /api/admin/messages/unread (D-078): chats waiting for a reply, for the Messages badge in the nav. */
export async function GET(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const { actor } = await staffForMessages();
    return NextResponse.json({ unread: await staffUnread(actor) }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
