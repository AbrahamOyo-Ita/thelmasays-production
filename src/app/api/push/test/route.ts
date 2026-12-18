import { NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";

export const runtime = "nodejs";

/** D-015: Sprint 0 test push. Sends one fixed, PII-free message (NTF-003) to the caller's own subscription. */
const PUSH_HOSTS = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)android\.googleapis\.com$/];

const schema = z.object({
  subscription: z.object({
    endpoint: z
      .string()
      .url()
      .refine((u) => {
        const url = new URL(u);
        return url.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(url.hostname));
      }, "Unknown push service"),
    keys: z.object({ p256dh: z.string().min(16).max(200), auth: z.string().min(8).max(100) }),
  }),
});

const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

function error(status: number, code: string, message: string, requestId: string) {
  return NextResponse.json({ error: { code, message, requestId } }, { status });
}

export async function POST(req: Request) {
  const requestId = crypto.randomUUID();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return error(429, "RATE_LIMITED", "Too many test pushes. Wait a minute and try again.", requestId);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return error(400, "VALIDATION_FAILED", "Send a JSON body.", requestId);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error(400, "VALIDATION_FAILED", "That push subscription is not valid.", requestId);

  const { publicKey, privateKey, subject } = serverEnv.vapid();
  setVapidDetails(subject, publicKey, privateKey);
  const payload = JSON.stringify({
    title: "New payment verified",
    body: "Crystal Clean. Tap to review. (Test notification)",
    url: "/admin?from=push",
    tag: "test-payment",
  });
  try {
    await sendNotification(parsed.data.subscription, payload, { TTL: 300, urgency: "high", topic: "test-payment" });
    return NextResponse.json({ ok: true, requestId }, { status: 201 });
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return error(410, "SUBSCRIPTION_GONE", "This device's subscription has expired. Turn notifications off and on again.", requestId);
    console.error("push failed", { requestId, status });
    return error(502, "PUSH_FAILED", "The push service did not accept the message. Try again in a moment.", requestId);
  }
}
