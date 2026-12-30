import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";

export function requestIdFrom(request: Request): string {
  const given = request.headers.get("x-request-id");
  return given && /^[A-Za-z0-9-]{8,64}$/.test(given) ? given : randomUUID();
}

/** PRD section 18 error body: { error: { code, message, requestId, fields? } }. */
export function errorResponse(error: unknown, requestId: string): NextResponse {
  const e = error instanceof DomainError ? error : fromDatabaseError(error);
  if (e.code === "INTERNAL") console.error(`[${requestId}]`, error);
  return NextResponse.json(
    { error: { code: e.code, message: e.message, requestId, ...(e.fields ? { fields: e.fields } : {}) } },
    { status: e.status, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Required on every POST that creates money, inventory, bookings or applications. */
export function idempotencyKey(request: Request): string {
  const key = request.headers.get("idempotency-key");
  if (!key || !UUID.test(key)) {
    throw new DomainError("VALIDATION_FAILED", "Send an Idempotency-Key header with a UUID.", { "Idempotency-Key": "Required" });
  }
  return key.toLowerCase();
}

/** Cookie-authenticated POSTs: refuse a browser request sent from another site (belt and braces with SameSite=Lax). */
export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let from: string | null = null;
  try {
    from = new URL(origin).host;
  } catch {
    from = null;
  }
  if (!host || from !== host) throw new DomainError("FORBIDDEN", "This request came from another site.");
}
