import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { getFileStore } from "@/lib/storage";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFrom(request);
  try {
    const actor = await getActor();
    if (actor.kind !== "user") throw new DomainError("UNAUTHENTICATED","Sign in to open the run sheet.");
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new DomainError("NOT_FOUND","Run sheet not found.");
    const path = await withTx(actor, async (tx) => {
      const { rows } = await tx.query<{ run_sheet_path: string | null }>(
        "select run_sheet_path from ops.engagement_delivery where booking_id=$1",[id]);
      return rows[0]?.run_sheet_path ?? null;
    });
    if (!path) throw new DomainError("NOT_FOUND","Run sheet not found.");
    const store = getFileStore();
    if (!store) throw new DomainError("SERVICE_UNAVAILABLE","File storage is unavailable.");
    return NextResponse.redirect(await store.signedUrl(path,60), { headers: {
      "cache-control":"no-store","referrer-policy":"no-referrer","x-request-id":requestId } });
  } catch (error) { return errorResponse(error,requestId); }
}
