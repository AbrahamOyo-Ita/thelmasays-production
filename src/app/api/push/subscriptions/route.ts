import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { removeSubscriptionByEndpoint, saveSubscription } from "@/domain/ntf/inbox";
import { getActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { deviceLabel, pushEndpoint, pushSubscriptionSchema } from "@/lib/push-subscription";

export const runtime = "nodejs";

/** ADM-003: the admin app registers this device for push after the person taps Enable notifications. */
async function signedIn() {
  if (!databaseConfigured()) throw new DomainError("SERVICE_UNAVAILABLE", "Notifications are not connected yet.");
  const actor = await getActor();
  if (actor.kind !== "user") throw new DomainError("UNAUTHENTICATED", "Sign in again to turn on notifications.");
  return actor;
}

export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const actor = await signedIn();
    const parsed = z.object({ subscription: pushSubscriptionSchema }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new DomainError("VALIDATION_FAILED", "This browser sent a push setup we cannot use. Try again.");
    const { endpoint, keys } = parsed.data.subscription;
    const id = await saveSubscription(actor, { endpoint, p256dh: keys.p256dh, auth: keys.auth, label: deviceLabel(request.headers.get("user-agent")) });
    return NextResponse.json({ id }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e, requestId);
  }
}

export async function DELETE(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const actor = await signedIn();
    const parsed = z.object({ endpoint: pushEndpoint }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new DomainError("VALIDATION_FAILED", "That device is not known.");
    const removed = await removeSubscriptionByEndpoint(actor, parsed.data.endpoint);
    return NextResponse.json({ removed }, { headers: { "x-request-id": requestId } });
  } catch (e) {
    return errorResponse(e, requestId);
  }
}
