import { NextResponse } from "next/server";
import { runNotificationWorker } from "@/domain/ntf/worker";
import { alertTech } from "@/lib/alert";
import { cronAuthorised } from "@/lib/cron-auth";
import { databaseConfigured } from "@/lib/db/server";
import { webPushSender } from "@/lib/push";

export const runtime = "nodejs";

/** PRD section 15: route new events and send queued pushes. Supabase Cron calls this every minute (SUPABASE-SETUP). */
export async function GET(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  if (!databaseConfigured()) return NextResponse.json({ skipped: "no database" });
  try {
    return NextResponse.json(await runNotificationWorker({ sendPush: webPushSender(), alert: alertTech }));
  } catch (e) {
    await alertTech("notification_worker", e);
    return NextResponse.json({ error: { code: "INTERNAL", message: "The notification worker failed." } }, { status: 500 });
  }
}
