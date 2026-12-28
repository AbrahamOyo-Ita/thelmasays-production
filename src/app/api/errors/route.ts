import { alertTech } from "@/lib/alert";
import { ClientErrorReport, frames, scrub } from "@/lib/error-report";

/**
 * Browser error reports (sent with navigator.sendBeacon by the inline observabilityBootstrap). Same origin only, at most 8 KB,
 * scrubbed again here, then forwarded to Sentry by alertTech. Rate limited per address in the proxy.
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
  const err = new Error(scrub(e.message));
  err.name = scrub(e.name, 80);
  await alertTech(
    "browser",
    err,
    { kind: e.kind, path: scrub(e.path.split("?")[0] ?? "/", 200), ...(e.digest ? { digest: scrub(e.digest, 80) } : {}) },
    { frames: e.frames.flatMap((f) => frames(` ${f}`, 1)) },
  );
  return new Response(null, { status: 204 });
}
