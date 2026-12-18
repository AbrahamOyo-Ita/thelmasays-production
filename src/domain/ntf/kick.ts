import "server-only";
import { after } from "next/server";
import { alertTech } from "@/lib/alert";
import { databaseConfigured } from "@/lib/db/server";
import { webPushSender } from "@/lib/push";
import { runNotificationWorker } from "./worker";

/**
 * NFR-REL-02 (event to push under 30 s): run the worker right after a response that emitted events.
 * Cron still runs it every minute, so a missed kick only delays, never loses, an alert.
 */
export function kickNotifications(): void {
  if (!databaseConfigured()) return;
  try {
    after(async () => {
      await runNotificationWorker({ sendPush: webPushSender(), alert: alertTech }).catch((e) => alertTech("notification_kick", e));
    });
  } catch {
    // Outside a request (tests, scripts): cron picks it up.
  }
}
