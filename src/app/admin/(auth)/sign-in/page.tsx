import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NotConnectedNotice } from "@/components/admin/auth/not-connected";
import { FormNotice } from "@/components/admin/auth/bits";
import { SignInForm } from "@/components/admin/auth/forms";
import { safeNext } from "@/lib/auth/gate";
import { getStaffSession } from "@/lib/auth/staff";
import { authConfigured } from "@/lib/supabase/config";
import { AuthHeading, one, type Search } from "../heading";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const REASONS: Record<string, string> = {
  idle: "You were signed out after 12 hours without activity. Sign in again to continue.",
  signed_out: "You are signed out.",
  password_updated: "Password saved. Sign in with your new password.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const next = safeNext(one(sp.next));
  if (authConfigured()) {
    const session = await getStaffSession();
    if (session.mode === "live") redirect(next);
  }
  const reason = REASONS[one(sp.reason)];
  return (
    <>
      {!authConfigured() && <NotConnectedNotice />}
      <AuthHeading title="Sign in" lead="Use the email your invitation was sent to." />
      {reason && (
        <div className="mb-5">
          <FormNotice message={reason} tone="info" />
        </div>
      )}
      <SignInForm next={next} />
    </>
  );
}
