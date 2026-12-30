import { NextResponse } from "next/server";
import { staffConversations } from "@/domain/crm/messages";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { staffForMessages } from "./staff";

/** GET /api/admin/messages?status=open|closed|all (D-078): the chat list and unread count, polled by the Messages screen. */
export async function GET(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const { actor } = await staffForMessages();
    const raw = new URL(request.url).searchParams.get("status");
    const status = raw === "closed" || raw === "all" ? raw : "open";
    return NextResponse.json(await staffConversations(actor, status), { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
