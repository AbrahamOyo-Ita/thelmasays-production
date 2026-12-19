import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfigured, supabaseEnv } from "@/lib/supabase/config";
import { isIdleExpired, SIGN_IN, withNext, ADMIN_IDLE_LIMIT_MS } from "@/lib/auth/gate";
import { accountSignInFor, isAccountOpen } from "@/lib/auth/customer-gate";

const ACTIVE_COOKIE = "ts_admin_active";
// Reachable without a session: sign-in screens, email links, invite acceptance, PWA files, offline page.
const OPEN_PATHS = ["/admin/sign-in", "/admin/auth", "/admin/invite", "/admin/manifest.webmanifest", "/admin/icons", "/admin/offline"];

/**
 * Optimistic admin gate (Next 16 proxy). Refreshes the Supabase session, signs staff out after 12 idle hours
 * (FND-ID-06) and sends visitors without a session to sign in. Staff and MFA checks happen again on the
 * server in requireStaff(), next to the data, because the proxy must stay fast.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const forwarded = new Headers(request.headers);
  forwarded.set("x-ts-path", path + request.nextUrl.search);
  const next = () => NextResponse.next({ request: { headers: forwarded } });

  if (!authConfigured()) return next();

  let response = next();
  const { url, key } = supabaseEnv();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = next();
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const open = OPEN_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  const redirectTo = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };

  // Customer accounts (FND-ID-01): sessions last 30 days (Supabase setting), no admin idle rule.
  if (path === "/account" || path.startsWith("/account/")) {
    if (signedIn || isAccountOpen(path)) return response;
    return redirectTo(accountSignInFor(path + request.nextUrl.search));
  }

  if (!signedIn) {
    response.cookies.delete(ACTIVE_COOKIE);
    return open ? response : redirectTo(withNext(SIGN_IN, path + request.nextUrl.search));
  }

  const now = Date.now();
  const last = Number(request.cookies.get(ACTIVE_COOKIE)?.value ?? NaN);
  if (isIdleExpired(Number.isFinite(last) ? last : null, now)) {
    await supabase.auth.signOut({ scope: "local" });
    const r = redirectTo(`${SIGN_IN}?reason=idle`);
    r.cookies.delete(ACTIVE_COOKIE);
    return r;
  }
  response.cookies.set(ACTIVE_COOKIE, String(now), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: Math.floor(ADMIN_IDLE_LIMIT_MS / 1000),
  });
  return response;
}

export const config = { matcher: ["/admin", "/admin/:path*", "/account", "/account/:path*"] };
