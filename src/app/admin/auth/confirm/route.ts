import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { emailLinkNext, SIGN_IN } from "@/lib/auth/gate";
import { authConfigured } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Email links land here: password reset, sign-up confirmation. Supports the token_hash template
 * (works on any device) and the PKCE ?code= flow (same browser). See docs/SUPABASE-SETUP.md.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = emailLinkNext(url.searchParams.get("next"));
  const fail = NextResponse.redirect(new URL(`${SIGN_IN}/forgot?expired=1`, request.url));
  if (!authConfigured()) return NextResponse.redirect(new URL(SIGN_IN, request.url));

  const supabase = await supabaseServer();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail;
  } else if (tokenHash && type && TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail;
  } else {
    return fail;
  }
  return NextResponse.redirect(new URL(next, request.url));
}
