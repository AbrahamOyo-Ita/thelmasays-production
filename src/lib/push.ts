import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { site } from "@/lib/site";

/** Web Push behind a small interface so the worker can be tested without a push service (NTF-007). */
export type PushMessage = {
  endpoint: string;
  p256dh: string;
  auth: string;
  payload: { title: string; body: string; tag: string; url: string };
  ttlSeconds: number;
  urgency: "high" | "normal";
};
export type PushOutcome = { kind: "accepted" } | { kind: "gone"; detail: string } | { kind: "error"; detail: string };
export type SendPush = (m: PushMessage) => Promise<PushOutcome>;

export function pushConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

export function webPushSender(): SendPush | null {
  if (!pushConfigured()) return null;
  const vapidDetails = {
    subject: process.env.VAPID_SUBJECT || `mailto:${site.email}`,
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    privateKey: process.env.VAPID_PRIVATE_KEY!,
  };
  return async (m) => {
    try {
      await sendNotification({ endpoint: m.endpoint, keys: { p256dh: m.p256dh, auth: m.auth } }, JSON.stringify(m.payload), {
        TTL: m.ttlSeconds,
        urgency: m.urgency,
        vapidDetails,
        timeout: 10_000,
      });
      return { kind: "accepted" };
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return { kind: "gone", detail: String(e.statusCode) };
      return { kind: "error", detail: e instanceof WebPushError ? `HTTP ${e.statusCode}` : e instanceof Error ? e.name : "error" };
    }
  };
}
