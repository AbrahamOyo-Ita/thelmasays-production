import { alertBrowserError } from "@/lib/alert";
import { ClientErrorReport, frames, scrub } from "@/lib/error-report";

/**
 * Browser error reports (sent with navigator.sendBeacon by the inline observabilityBootstrap). Same origin only, at most 8 KB,
 * scrubbed again here, then forwarded to Sentry by alertBrowserError. Rate limited per address in the proxy.
 * Always answers 204: a reporter must never cause a second error.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 204 });
  const text = await request.text().catch(() => "");
  if (text.length > 8_192) return new Response(null, { status: 204 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 204 });
  }
  const r = ClientErrorReport.safeParse(body);
  if (!r.success) return new Response(null, { status: 204 });
  const e = r.data;
  await alertBrowserError({
    kind: e.kind,
    name: scrub(e.name, 80),
    message: scrub(e.message),
    path: scrub(e.path.split("?")[0] ?? "/", 200),
    frames: e.frames.flatMap((f) => frames(` ${f}`, 1)),
    ...(e.digest ? { digest: scrub(e.digest, 80) } : {}),
  });
  return new Response(null, { status: 204 });
}
