import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { reserveTickets } from "@/domain/evt/tickets";
import { orderSchema } from "@/domain/evt/order-schema";
import { kickNotifications } from "@/domain/ntf/kick";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { emailConfigured, sendEmail } from "@/lib/email";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { makeReference } from "@/lib/reference";

/**
 * POST /api/tickets/orders (EVT-003, EVT-004): hold tickets for 10 minutes and return a pay link, or confirm at once when free.
 * Idempotency-Key required. Any amount in the body is ignored: prices come from the ticket types in the database.
 */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    const body = await request.json().catch(() => null);
    if (body && typeof body === "object" && ("totalKobo" in body || "amount" in body)) console.warn("client amount ignored", { requestId });
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[i.path.join(".")] ??= i.message;
      throw new DomainError("VALIDATION_FAILED", "Some details need another look.", fields);
    }
    if (!databaseConfigured() && demoAllowed()) {
      return NextResponse.json({ reference: makeReference("TK"), status: "confirmed", payPath: null, totalKobo: "0", expiresAt: null, replay: false, demo: true },
        { headers: { "x-request-id": requestId } });
    }
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const d = parsed.data;
    const r = await reserveTickets({ ...d, phone: d.phone ?? null, accessCode: d.accessCode ?? null, promoCode: d.promoCode ?? null,
      items: d.items.map((i) => ({ ticketTypeId: i.ticketTypeId, attendees: i.attendees.map((a) => ({ name: a.name, email: a.email ?? null })) })), idempotencyKey: key },
      { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin });
    kickNotifications();
    return NextResponse.json({ ...r, expiresAt: r.expiresAt?.toISOString() ?? null, demo: false }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
