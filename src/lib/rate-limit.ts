import { createHash } from "node:crypto";

/**
 * SEC-09: abuse protection for public form submissions.
 * Many Nigerian mobile users share one public address (carrier NAT), so limits count per form, not per site,
 * and the check fails open (see rate-limit-server.ts). OPEN-QUESTIONS Q18 asks whether launches need more headroom.
 */
export type Limit = { scope: string; max: number; windowSeconds: number };

/** PRD section 18: public forms 5 per minute and 20 per hour per address. Both windows must allow the request. */
const PUBLIC_FORM: Omit<Limit, "scope">[] = [
  { max: 5, windowSeconds: 60 },
  { max: 20, windowSeconds: 3600 },
];

/** Paths a visitor can POST to without staff rights. Webhooks, cron, staff check-in and admin APIs are never limited here. */
const PUBLIC_API = new Set([
  "/api/jobs/apply",
  "/api/jobs/employers",
  "/api/herhaven/applications",
  "/api/events/vendors",
  "/api/tickets/orders",
  "/api/payments/guest",
  "/api/payments/initialize",
  "/api/payments/invoice",
  "/api/payments/transfers",
  "/api/productions/brief-files",
]);

const windows = (scope: string): Limit[] => PUBLIC_FORM.map((w) => ({ scope: `${scope}:${w.windowSeconds}`, ...w }));

/**
 * Which limits apply to this request (empty when none). Server Actions on public and customer pages post to the
 * page URL with a Next-Action header. Admin actions are staff-only and already gated.
 */
export function limitsFor(method: string, path: string, headers: Headers): Limit[] {
  if (method !== "POST") return [];
  if (PUBLIC_API.has(path)) return windows(path);
  // D-078: a chat sends many short messages, so it gets its own, roomier limit.
  if (path === "/api/chat/send") return [{ scope: "chat:60", max: 30, windowSeconds: 60 }, { scope: "chat:3600", max: 300, windowSeconds: 3600 }];
  // Browser error reports: a page in a crash loop must not flood Sentry. Separate from form limits.
  if (path === "/api/errors") return [{ scope: "errors:60", max: 20, windowSeconds: 60 }];
  if (path.startsWith("/api/") || path === "/admin" || path.startsWith("/admin/")) return [];
  if (headers.has("next-action")) return windows(`action:${path}`);
  return [];
}

/**
 * The client address as the hosting edge reports it. Netlify sets x-nf-client-connection-ip, Vercel x-real-ip;
 * otherwise the first x-forwarded-for hop is the client.
 */
export function clientAddress(headers: Headers): string {
  const real = (headers.get("x-nf-client-connection-ip") ?? headers.get("x-real-ip"))?.trim();
  if (real) return real;
  const first = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || "unknown";
}

/** Buckets are hashed so no address is ever stored. */
export function bucketFor(scope: string, address: string): string {
  return createHash("sha256").update(`${scope}\u0000${address}`).digest("hex");
}

/** Per-instance fallback for previews without a database. Fixed windows, pruned as it goes. */
const memory = new Map<string, { start: number; hits: number }>();
export function memoryHit(bucket: string, limit: Limit, now = Date.now()): boolean {
  const start = Math.floor(now / (limit.windowSeconds * 1000)) * limit.windowSeconds * 1000;
  const entry = memory.get(bucket);
  const hits = entry && entry.start === start ? entry.hits + 1 : 1;
  memory.set(bucket, { start, hits });
  if (memory.size > 5000) {
    for (const [k, v] of memory) if (v.start < start) memory.delete(k);
  }
  return hits <= limit.max;
}

export function resetMemoryLimits(): void {
  memory.clear();
}
