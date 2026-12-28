import "server-only";
import { randomUUID } from "node:crypto";
import { scrub } from "@/lib/error-report";

/**
 * NTF-012: tell the technical admin when background work fails, through Sentry, independent of push.
 * Sends a minimal event to the Sentry store endpoint from SENTRY_DSN. Only codes and IDs, never personal data.
 */
export function parseDsn(dsn: string | undefined): { url: string; key: string } | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+/, "");
    if (!u.username || !/^\d+$/.test(project) || u.protocol !== "https:") return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/store/`, key: u.username };
  } catch {
    return null;
  }
}

export async function alertTech(where: string, error: unknown, tags: Record<string, string> = {}, extra: Record<string, unknown> = {}): Promise<void> {
  // Messages can carry values from the failing input (a SQL error, a parse error): scrub them like browser reports.
  const code = error instanceof Error ? scrub(`${error.name}: ${error.message}`) : "Unknown error";
  console.error(`[alert] ${where}`, code, tags);
  const dsn = parseDsn(process.env.SENTRY_DSN);
  if (!dsn) return;
  await fetch(dsn.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=thelmasays-alert/1.0`,
    },
    body: JSON.stringify({
      event_id: randomUUID().replaceAll("-", ""),
      timestamp: new Date().toISOString(),
      level: "error",
      platform: "node",
      logger: where,
      message: { formatted: `${where}: ${code}` },
      tags: { where, ...tags },
      extra,
      environment: process.env.VERCEL_ENV ?? "development",
    }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => {});
}
