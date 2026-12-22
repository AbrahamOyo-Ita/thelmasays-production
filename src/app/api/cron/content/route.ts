import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { withTx } from "@/lib/db/server";
import { cmsTag } from "@/domain/cms/public";

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** WEB-002 scheduled publishing: every 5 minutes by Supabase Cron (pg_net) or Vercel Cron with CRON_SECRET. */
export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  const keys = await withTx({ kind: "service" }, async (tx) => (await tx.query<{ k: string }>("select k from cms.fn_publish_due() as k")).rows.map((r) => r.k));
  for (const key of keys) revalidateTag(cmsTag(key), { expire: 0 });
  return NextResponse.json({ published: keys });
}
