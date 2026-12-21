import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { errorResponse, requestIdFrom } from "@/lib/http";
import { getFileStore } from "@/lib/storage";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFrom(request);
  try {
    const actor = await getActor();
    if (actor.kind !== "user") throw new DomainError("UNAUTHENTICATED", "Sign in to open this file.");
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new DomainError("NOT_FOUND", "File not found.");
    const path = await withTx(actor, async (tx) => {
      const { rows } = await tx.query<{ storage_path: string }>(
        "select storage_path from ops.production_brief_files where id=$1", [id]);
      return rows[0]?.storage_path ?? null;
    });
    if (!path) throw new DomainError("NOT_FOUND", "File not found.");
    const store = getFileStore();
    if (!store) throw new DomainError("SERVICE_UNAVAILABLE", "This file is unavailable just now.");
    const url = await store.signedUrl(path, 60);
    return NextResponse.redirect(url, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer",
      "x-request-id": requestId } });
  } catch (error) { return errorResponse(error, requestId); }
}
