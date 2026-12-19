import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { ACCOUNT_SIGN_IN, safeAccountNext } from "@/lib/auth/customer-gate";
import { authConfigured } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["signup", "magiclink", "recovery", "email_change", "email"];

/** Customer email links: sign-up confirmation and password reset. Token-hash and PKCE code flows. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeAccountNext(url.searchParams.get("next"));
  const fail = NextResponse.redirect(new URL(`${ACCOUNT_SIGN_IN}?expired=1`, request.url));
  if (!authConfigured()) return NextResponse.redirect(new URL(ACCOUNT_SIGN_IN, request.url));
  const supabase = await supabaseServer();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  if (code) {
    if ((await supabase.auth.exchangeCodeForSession(code)).error) return fail;
  } else if (tokenHash && type && TYPES.includes(type)) {
    if ((await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error) return fail;
  } else {
    return fail;
  }
  return NextResponse.redirect(new URL(next, request.url));
}
