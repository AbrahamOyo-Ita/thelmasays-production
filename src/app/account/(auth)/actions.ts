"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "@/lib/zod";
import { PASSWORD_MIN } from "@/lib/auth/gate";
import { ACCOUNT_SIGN_IN, safeAccountNext } from "@/lib/auth/customer-gate";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { authConfigured } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";

/** FND-ID-01: customer sign-up, sign-in and password reset. Answers never reveal whether an email has an account. */

export type AccountFormState = { error?: string; fields?: Record<string, string>; message?: string } | null;

const NOT_CONNECTED: AccountFormState = { error: "Accounts are not switched on yet. Message us on WhatsApp and we will help." };

function message(code: string | undefined, fallback = "Something went wrong. Try again in a minute."): string {
  switch (code) {
    case "invalid_credentials":
      return "That email and password do not match. Check both and try again.";
    case "email_not_confirmed":
      return "Confirm your email first. Use the link we sent you, or ask for a new one below.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait 15 minutes, then try again.";
    case "weak_password":
      return `Choose a stronger password: at least ${PASSWORD_MIN} characters, not one found in data leaks.`;
    case "same_password":
      return "Choose a password you have not used here before.";
    default:
      return fallback;
  }
}

async function origin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

const confirmUrl = async (next: string) => `${await origin()}/account/auth/confirm?next=${encodeURIComponent(next)}`;
const issues = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));

const signUpInput = z
  .object({
    name: z.string().trim().min(2, "Enter your name.").max(120),
    email: z.email("Enter your email, like ada@example.com.").max(254),
    password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`).max(200),
  });

export async function signUpAction(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = signUpInput.safeParse({ name: form.get("name"), email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { fields: issues(parsed.error) };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.name }, emailRedirectTo: await confirmUrl("/account") },
  });
  if (error?.code === "weak_password") return { fields: { password: message(error.code) } };
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") return { error: message(error.code) };
  // An existing address gets the same answer (Supabase returns a user with no identities): no enumeration.
  redirect("/account/check-email");
}

const signInInput = z.object({
  email: z.email("Enter your email, like ada@example.com.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
  next: z.string().max(500).optional(),
});

export async function accountSignInAction(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!authConfigured() || !databaseConfigured()) return NOT_CONNECTED;
  const parsed = signInInput.safeParse({ email: form.get("email"), password: form.get("password"), next: form.get("next") ?? undefined });
  if (!parsed.success) return { fields: issues(parsed.error) };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email.toLowerCase(), password: parsed.data.password });
  if (error || !data.user) return { error: message(error?.code) };
  await withTx({ kind: "user", userId: data.user.id, email: data.user.email, aal: "aal1" }, (tx) =>
    tx.query("select audit.fn_log('auth.signed_in', 'user', auth.uid(), null, '{\"area\":\"account\"}')"),
  ).catch(() => {});
  redirect(safeAccountNext(parsed.data.next));
}

export async function resendConfirmationAction(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = z.email().safeParse(form.get("email"));
  if (!parsed.success) return { fields: { email: "Enter the email you signed up with." } };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resend({ type: "signup", email: parsed.data.toLowerCase(), options: { emailRedirectTo: await confirmUrl("/account") } });
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") return { error: message(error.code) };
  return { message: "If that email is waiting to be confirmed, a new link is on its way." };
}

export async function accountForgotAction(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = z.email().safeParse(form.get("email"));
  if (!parsed.success) return { fields: { email: "Enter the email you sign in with." } };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.toLowerCase(), { redirectTo: await confirmUrl("/account/new-password") });
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") return { error: message(error.code) };
  return { message: "If that email has an account, a reset link is on its way. It works for 1 hour." };
}

const newPasswordInput = z
  .object({ password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`).max(200), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "The two passwords do not match.", path: ["confirm"] });

export async function accountNewPasswordAction(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  if (!authConfigured()) return NOT_CONNECTED;
  const parsed = newPasswordInput.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { fields: issues(parsed.error) };
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Your reset link has expired. Ask for a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { fields: { password: message(error.code) } };
  redirect("/account");
}

export async function accountSignOutAction(): Promise<void> {
  if (authConfigured()) await (await supabaseServer()).auth.signOut({ scope: "local" });
  redirect(ACCOUNT_SIGN_IN);
}
