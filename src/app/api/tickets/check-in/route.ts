import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { checkIn } from "@/domain/evt/tickets";
import { getStaffSession } from "@/lib/auth/staff";
import { DomainError } from "@/lib/db/errors";
import { errorResponse, requestIdFrom } from "@/lib/http";

const body = z.union([
  z.object({ eventId: z.uuid(), token: z.string().min(1).max(500) }),
  z.object({ eventId: z.uuid(), ticketId: z.uuid() }),
]);

/**
 * POST /api/tickets/check-in (EVT-102, PRD section 17). Staff session required.
 * 200 {result:"admitted", attendeeFirstName, ticketType}; 409 {result:"already_used", usedAt}; 404 {result:"not_valid"}.
 */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const s = await getStaffSession();
    if (s.mode !== "live") throw new DomainError("UNAUTHENTICATED", "Sign in with a staff account first.");
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new DomainError("VALIDATION_FAILED", "Send an event and a ticket code.");
    const p = parsed.data;
    const r = await checkIn(s.actor, p.eventId, "token" in p ? { token: p.token } : { ticketId: p.ticketId });
    const h = { "x-request-id": requestId, "cache-control": "no-store" };
    if (r.result === "admitted") return NextResponse.json({ result: r.result, attendeeFirstName: r.attendeeFirstName, ticketType: r.ticketType }, { headers: h });
    if (r.result === "already_used") return NextResponse.json({ result: r.result, usedAt: r.usedAt.toISOString(), attendeeFirstName: r.attendeeFirstName, ticketType: r.ticketType }, { status: 409, headers: h });
    return NextResponse.json({ result: "not_valid" }, { status: 404, headers: h });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
