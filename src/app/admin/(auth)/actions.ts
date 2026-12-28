"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "@/lib/zod";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { decideAdminAccess, lastAuthenticatedAt, PASSWORD_MIN, safeNext, SIGN_IN, withNext } from "@/lib/auth/gate";
import { authConfigured } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";

export type AuthFormState = {
  error?: string;
  fields?: Record<string, string>;
  message?: string;
  /** Two-step setup: what to show for step 2. */
  setup?: { factorId: string; qr: string; secret: string };
} | null;

const NOT_CONNECTED: AuthFormState = { error: "Staff sign-in is not switched on yet. Ask the technical admin." };

/** Supabase error codes → copy that says what happened and what to do next. */
function authMessage(code: string | undefined, fallback = "Something went wrong. Try again in a minute."): string {
  switch (code) {
    case "invalid_credentials":
      return "That email and password do not match. Check both and try again.";
    case "email_not_confirmed":
      return "Confirm your email first. Use the link we sent you, then sign in.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait 15 minutes, then try again.";
    case "mfa_verification_failed":
    case "invalid_mfa_code":
      return "That code did not work. Codes change every 30 seconds, so enter the newest one.";
    case "mfa_challenge_expired":
      return "That code took too long. Enter the newest code from your app.";
    case "weak_password":
      return `Choose a stronger password: at least ${PASSWORD_MIN} characters, not one found in data leaks.`;
    case "same_password":
      return "Choose a password you have not used here before.";
    case "otp_expired":
      return "That link has expired. Ask for a new one.";
    default:
      return fallback;
  }
}

async function origin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

// ---------------------------------------------------------------- sign in

const signInInput = z.object({
  email: z.email("Enter your work email, like name@thelmasays.com.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
  next: z.string().max(500).optional(),
});

export async function signInAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured() || !databaseConfigured()) return NOT_CONNECTED;
  const parsed = signInInput.safeParse({ email: form.get("email"), password: form.get("password"), next: form.get("next") ?? undefined });
  if (!parsed.success) {
    return { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const { email, password } = parsed.data;
  const next = safeNext(parsed.data.next);
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.toLowerCase(), password });
  if (error || !data.user) return { error: authMessage(error?.code) };

  const actor = { kind: "user" as const, userId: data.user.id, email: data.user.email, aal: "aal1" as const };
  const access = await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ is_staff: boolean; needs_mfa: boolean }>("select is_staff, needs_mfa from core.fn_my_access()");
    await tx.query("select audit.fn_log('auth.signed_in', 'user', auth.uid(), null, '{}')");
    return rows[0] ?? { is_staff: false, needs_mfa: false };
  });
  if (!access.is_staff) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This account does not have staff access. If you were invited, use the link in your invitation email." };
  }
  const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const result = decideAdminAccess({
    signedIn: true,
    isStaff: true,
    needsMfa: access.needs_mfa,
    aal: aal.data?.currentLevel === "aal2" ? "aal2" : "aal1",
    hasVerifiedFactor: aal.data?.nextLevel === "aal2",
    path: next,
  });
  redirect(result.kind === "redirect" ? result.to : next);
}

// ---------------------------------------------------------------- two-step code (sign-in)

const codeInput = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
  next: z.string().max(500).optional(),
});

export async function verifyCodeAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = codeInput.safeParse({ code: String(form.get("code") ?? "").replace(/\s/g, ""), next: form.get("next") ?? undefined });
  if (!parsed.success) return { fields: { code: parsed.error.issues[0]!.message } };
  const supabase = await supabaseServer();
  const factors = await supabase.auth.mfa.listFactors();
  const totp = factors.data?.totp.find((f) => f.status === "verified");
  if (!totp) redirect(withNext("/admin/sign-in/two-step-setup", safeNext(parsed.data.next)));
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: parsed.data.code });
  if (error) return { fields: { code: authMessage(error.code, "That code did not work. Enter the newest code from your app.") } };
  // FND-AUD-01: logins are audited, including the second step.
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub && databaseConfigured()) {
    await withTx({ kind: "user", userId: data.claims.sub, aal: "aal2" }, (tx) => tx.query("select audit.fn_log('auth.mfa_verified', 'user', auth.uid(), null, '{}')")).catch(() => {});
  }
  redirect(safeNext(parsed.data.next));
}

// ---------------------------------------------------------------- two-step setup (FND-ID-05)

export async function startTwoStepSetupAction(): Promise<AuthFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const supabase = await supabaseServer();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) redirect(SIGN_IN);
  // Clear half-finished setups so the new QR code is the only pending one.
  const factors = await supabase.auth.mfa.listFactors();
  for (const f of factors.data?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
  if (error || !data) return { error: authMessage(error?.code, "We could not start the setup. Try again.") };
  return { setup: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

const confirmInput = codeInput.extend({ factorId: z.uuid() });

export async function confirmTwoStepSetupAction(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = confirmInput.safeParse({
    code: String(form.get("code") ?? "").replace(/\s/g, ""),
    next: form.get("next") ?? undefined,
    factorId: form.get("factorId"),
  });
  if (!parsed.success) return { ...prev, fields: { code: parsed.error.issues[0]!.message } };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: parsed.data.factorId, code: parsed.data.code });
  if (error) return { ...prev, fields: { code: authMessage(error.code) } };
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub && databaseConfigured()) {
    await withTx({ kind: "user", userId: data.claims.sub, aal: "aal2" }, (tx) =>
      tx.query("select audit.fn_log('auth.mfa_enrolled', 'user', auth.uid(), null, '{}')"),
    ).catch(() => {});
  }
  redirect(safeNext(parsed.data.next));
}

// ---------------------------------------------------------------- password reset

export async function forgotPasswordAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = z.email().safeParse(form.get("email"));
  if (!parsed.success) return { fields: { email: "Enter the email you sign in with." } };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.toLowerCase(), {
    redirectTo: `${await origin()}/admin/auth/confirm?next=${encodeURIComponent("/admin/sign-in/new-password")}`,
  });
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") return { error: authMessage(error.code) };
  // Same answer whether or not the account exists (no enumeration).
  return { message: "If that email has a staff account, a reset link is on its way. It works for 1 hour." };
}

const newPasswordInput = z
  .object({
    password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`).max(200),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords do not match.", path: ["confirm"] });

export async function newPasswordAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = newPasswordInput.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const supabase = await supabaseServer();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return { error: "Your reset link has expired. Ask for a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { fields: { password: authMessage(error.code) } };
  redirect("/admin");
}

// ---------------------------------------------------------------- invitations (FND-ID-04)

export async function tokenHash(token: string): Promise<Buffer> {
  return createHash("sha256").update(token, "utf8").digest();
}

const TOKEN = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);

const inviteSignUpInput = z.object({
  token: TOKEN,
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`).max(200),
});

export async function inviteSignUpAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured() || !databaseConfigured()) return NOT_CONNECTED;
  const parsed = inviteSignUpInput.safeParse({ token: form.get("token"), fullName: form.get("fullName"), password: form.get("password") });
  if (!parsed.success) return { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const invite = await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{ email: string; state: string }>("select email, state from core.fn_invite_preview($1)", [await tokenHash(parsed.data.token)]);
    return rows[0];
  });
  if (!invite || invite.state !== "valid") return { error: "This invitation is no longer valid. Ask for a new one." };
  const supabase = await supabaseServer();
  const back = `/admin/invite?token=${parsed.data.token}`;
  const { data, error } = await supabase.auth.signUp({
    email: invite.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.fullName }, emailRedirectTo: `${await origin()}/admin/auth/confirm?next=${encodeURIComponent(back)}` },
  });
  if (error) return { fields: { password: authMessage(error.code) } };
  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && data.user.identities?.length === 0) {
    return { error: "You already have an account. Sign in, then open your invitation link again." };
  }
  if (data.session) redirect(back);
  return { message: `Check ${invite.email} for a confirmation link. It brings you back here to finish joining.` };
}

export async function acceptInviteAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!authConfigured() || !databaseConfigured()) return NOT_CONNECTED;
  const token = TOKEN.safeParse(form.get("token"));
  if (!token.success) return { error: "This invitation link is not complete. Open it again from your email." };
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect(withNext(SIGN_IN, `/admin/invite?token=${token.data}`));
  try {
    await withTx({ kind: "user", userId: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined, aal: claims.aal === "aal2" ? "aal2" : "aal1" }, (tx) =>
      tx.query("select core.fn_accept_invite($1)", [createHash("sha256").update(token.data).digest()]),
    );
  } catch (e) {
    const err = e as { message?: string };
    return { error: err.message && err.message !== "Something went wrong on our side. Try again in a minute." ? err.message : "We could not accept this invitation. Ask for a new one." };
  }
  redirect("/admin");
}

// ---------------------------------------------------------------- sign out

export async function signOutAction(): Promise<void> {
  if (authConfigured()) {
    const supabase = await supabaseServer();
    await supabase.auth.signOut({ scope: "local" });
    (await cookies()).delete("ts_admin_active");
  }
  redirect(`${SIGN_IN}?reason=signed_out`);
}

/** FND-ID-06 helper for sensitive actions (refunds, approvals): true if a password or code was entered in the last 10 minutes. */
export async function hasRecentAuth(): Promise<boolean> {
  if (!authConfigured()) return false;
  const { data } = await (await supabaseServer()).auth.getClaims();
  const at = lastAuthenticatedAt(data?.claims?.amr);
  return at !== null && Date.now() - at <= 10 * 60_000;
}

