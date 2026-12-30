import { NextResponse } from "next/server";
import { staffTransition } from "@/domain/crm/messages";
import { kickNotifications } from "@/domain/ntf/kick";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom, requireSameOrigin } from "@/lib/http";
import { staffForMessages } from "../../staff";

/** POST /api/admin/messages/:id/status {to: "open"|"closed"} (D-078). Goes through crm.fn_conversation_transition. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFrom(request);
  try {
    requireSameOrigin(request);
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new DomainError("NOT_FOUND", "Conversation not found.");
    const body = (await request.json().catch(() => null)) as { to?: string } | null;
    if (body?.to !== "open" && body?.to !== "closed") throw new DomainError("VALIDATION_FAILED", "Choose open or closed.");
    const { actor } = await staffForMessages();
    await staffTransition(actor, id, body.to);
    kickNotifications();
    return NextResponse.json({ status: body.to }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
