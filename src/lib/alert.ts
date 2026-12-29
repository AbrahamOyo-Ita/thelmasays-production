import "server-only";
import * as Sentry from "@sentry/nextjs";
import { scrub, type ClientErrorReport } from "@/lib/error-report";

const FLUSH_MS = 5_000;

/**
 * NTF-012: tell the technical admin when background work fails, through Sentry, independent of push.
 * Only codes and IDs in tags, never personal data. Waits for delivery, because a serverless function may stop as soon
 * as it answers. Without SENTRY_DSN it only logs.
 */
export async function alertTech(where: string, error: unknown, tags: Record<string, string> = {}): Promise<void> {
  // Messages can carry values from the failing input (a SQL error, a parse error): scrub them like browser reports.
  const code = error instanceof Error ? scrub(`${error.name}: ${error.message}`) : "Unknown error";
  console.error(`[alert] ${where}`, code, tags);
  Sentry.captureException(error instanceof Error ? error : new Error("Unknown error"), { tags: { where, ...tags } });
  await Sentry.flush(FLUSH_MS);
}

/** `/_next/static/chunks/a.js:1:200` to a Sentry frame. Null when it is not a location. */
export function browserFrame(location: string): Sentry.StackFrame | null {
  const m = location.match(/^(.+):(\d+):(\d+)$/);
  return m ? { filename: m[1], lineno: Number(m[2]), colno: Number(m[3]), in_app: true } : null;
}

/** A browser error, already validated and scrubbed by /api/errors. Keeps the browser's stack, not this server's. */
export async function alertBrowserError(report: ClientErrorReport): Promise<void> {
  // Sentry lists the frame that threw last; browsers list it first.
  const frames = report.frames.map(browserFrame).filter((f) => f !== null).reverse();
  Sentry.captureEvent({
    level: "error",
    // Not "javascript": Sentry attaches the sender's IP address to those.
    platform: "node",
    exception: { values: [{ type: report.name, value: report.message, ...(frames.length ? { stacktrace: { frames } } : {}) }] },
    tags: { where: "browser", kind: report.kind, path: report.path, ...(report.digest ? { digest: report.digest } : {}) },
  });
  await Sentry.flush(FLUSH_MS);
}
