import type { Metadata } from "next";
import { AccountNewPasswordForm } from "@/components/account/auth-forms";
import { AccountHeading } from "@/components/account/heading";

export const metadata: Metadata = { title: "Choose a new password" };

export default function AccountNewPassword() {
  return (
    <>
      <AccountHeading title="Choose a new password" />
      <AccountNewPasswordForm />
    </>
  );
}
