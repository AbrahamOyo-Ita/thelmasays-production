import type { Metadata } from "next";
import Link from "next/link";
import { NotConnectedNotice } from "@/components/admin/auth/not-connected";
import { ForgotForm } from "@/components/admin/auth/forms";
import { authConfigured } from "@/lib/supabase/config";
import { AuthHeading } from "../../heading";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <>
      {!authConfigured() && <NotConnectedNotice />}
      <AuthHeading title="Reset your password" lead="We will email you a link to choose a new one." />
      <ForgotForm />
      <Link href="/admin/sign-in" className="mt-6 self-center py-2 text-small font-semibold text-burgundy-700 underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </>
  );
}
