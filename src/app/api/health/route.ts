import { NextResponse } from "next/server";
import { databaseConfigured, withTx } from "@/lib/db/server";

export const dynamic = "force-dynamic";

/** GET /api/health: for uptime monitors. Says whether the database answers; never returns configuration or secrets. */
export async function GET() {
  const started = Date.now();
  let db: "ok" | "down" | "not_connected" = "not_connected";
  if (databaseConfigured()) {
    db = await withTx({ kind: "anon" }, (tx) => tx.query("select 1")).then(() => "ok" as const, () => "down" as const);
  }
  const ok = db !== "down";
  return NextResponse.json({ status: ok ? "ok" : "degraded", db, ms: Date.now() - started }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
