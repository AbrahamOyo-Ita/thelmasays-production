import type { Metadata } from "next";
import { NotConnectedNotice } from "@/components/admin/auth/not-connected";
import { NewPasswordForm } from "@/components/admin/auth/forms";
import { authConfigured } from "@/lib/supabase/config";
import { AuthHeading } from "../../heading";

export const metadata: Metadata = { title: "Choose a new password" };

export default function NewPasswordPage() {
  return (
    <>
      {!authConfigured() && <NotConnectedNotice />}
      <AuthHeading title="Choose a new password" />
      <NewPasswordForm />
    </>
  );
}
