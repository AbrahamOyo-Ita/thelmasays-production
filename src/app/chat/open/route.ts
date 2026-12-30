import { NextResponse } from "next/server";
import { CHAT_COOKIE, CHAT_COOKIE_MAX_AGE } from "@/domain/crm/messages";
import { hashGuestToken } from "@/lib/guest-token";

/**
 * GET /chat/open?t=... (D-078): the link in a reply email. Moves the private token into the httpOnly cookie, then
 * opens /chat without it, so the token never stays in the address bar, history or a referrer.
 */
export function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t");
  const res = NextResponse.redirect(new URL("/chat", url), { status: 303 });
  res.headers.set("cache-control", "no-store");
  res.headers.set("referrer-policy", "no-referrer");
  if (token && hashGuestToken(token)) {
    res.cookies.set(CHAT_COOKIE, token, { httpOnly: true, secure: url.protocol === "https:", sameSite: "lax", path: "/", maxAge: CHAT_COOKIE_MAX_AGE });
  }
  return res;
}
