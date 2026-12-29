import { ticketPath } from "@/domain/evt/tickets";
import { qrGif } from "@/lib/qr";
import { site } from "@/lib/site";

export const runtime = "nodejs";

const TICKET_TOKEN = /^[A-Za-z0-9_-]{22}$/;

/**
 * EVT-005, D-077: the ticket QR as an image for email clients. It encodes the ticket page address and nothing else,
 * so it needs no database read: a made-up token gives a code that opens nothing. Never indexed, never shared caches.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const clean = token.replace(/\.gif$/, "");
  if (!TICKET_TOKEN.test(clean)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const origin = process.env.NEXT_PUBLIC_SITE_URL || site.url;
  const gif = qrGif(`${origin}${ticketPath(clean)}`);
  return new Response(new Uint8Array(gif), {
    headers: {
      "Content-Type": "image/gif",
      "Content-Length": String(gif.byteLength),
      "Cache-Control": "private, max-age=86400",
      "X-Robots-Tag": "noindex, nofollow, noimageindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
