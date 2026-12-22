import type { Metadata } from "next";
import { SignUpForm } from "@/components/account/auth-forms";
import { AccountHeading } from "@/components/account/heading";

export const metadata: Metadata = { title: "Create your account" };

export default function AccountSignUp() {
  return (
    <>
      <AccountHeading
        title="Create your account"
        lead="Already sent us a request or registered for training? Use the same email and it all shows up once you confirm."
      />
      <SignUpForm />
    </>
  );
}
