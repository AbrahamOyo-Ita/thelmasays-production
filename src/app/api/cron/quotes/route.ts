import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { withTx } from "@/lib/db/server";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || Buffer.byteLength(given) !== Buffer.byteLength(`Bearer ${secret}`) ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(`Bearer ${secret}`))) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  }
  const expired = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ n: number }>("select ops.fn_expire_quotes() as n");
    return rows[0]?.n ?? 0;
  });
  return NextResponse.json({ expired });
}
