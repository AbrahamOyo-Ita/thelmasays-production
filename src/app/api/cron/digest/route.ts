import { NextResponse } from "next/server";
import { runDigest, runNotificationWorker } from "@/domain/ntf/worker";
import { alertTech } from "@/lib/alert";
import { cronAuthorised } from "@/lib/cron-auth";
import { databaseConfigured } from "@/lib/db/server";
import { emailConfigured, sendEmail } from "@/lib/email";
import { webPushSender } from "@/lib/push";

export const runtime = "nodejs";

/** NTF-006: daily at 7:00 AM Lagos (06:00 UTC, vercel.json). Routes anything pending first so the digest is complete. */
export async function GET(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  if (!databaseConfigured()) return NextResponse.json({ skipped: "no database" });
  try {
    const worker = await runNotificationWorker({ sendPush: webPushSender(), alert: alertTech });
    if (!emailConfigured()) return NextResponse.json({ worker, digest: "skipped: email not set up" });
    const digest = await runDigest({ sendEmail, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" });
    if (digest.failed > 0) await alertTech("notification_digest", new Error(`${digest.failed} digest emails failed`));
    return NextResponse.json({ worker, digest });
  } catch (e) {
    await alertTech("notification_digest", e);
    return NextResponse.json({ error: { code: "INTERNAL", message: "The digest failed." } }, { status: 500 });
  }
}
