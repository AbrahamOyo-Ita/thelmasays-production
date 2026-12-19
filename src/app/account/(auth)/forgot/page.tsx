import type { Metadata } from "next";
import { AccountForgotForm } from "@/components/account/auth-forms";
import { AccountHeading } from "@/components/account/heading";

export const metadata: Metadata = { title: "Reset your password" };

export default function AccountForgot() {
  return (
    <>
      <AccountHeading title="Reset your password" lead="Enter your email and we will send you a link to choose a new one." />
      <AccountForgotForm />
    </>
  );
}
