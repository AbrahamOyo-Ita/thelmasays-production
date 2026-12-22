import type { Metadata } from "next";
import Link from "next/link";
import { ResendForm } from "@/components/account/auth-forms";
import { AccountHeading } from "@/components/account/heading";

export const metadata: Metadata = { title: "Check your email" };

export default function CheckEmail() {
  return (
    <>
      <AccountHeading
        title="Check your email"
        lead="We sent you a link to confirm your address. Open it on this device and your account is ready. The link works for 24 hours."
      />
      <div className="rounded-card bg-porcelain p-5">
        <p className="mb-4 text-small text-grey-700">No email after a few minutes? Check spam, or send a new link.</p>
        <ResendForm />
      </div>
      <Link href="/account/sign-in" className="mt-6 self-center text-small font-semibold text-burgundy-700 underline underline-offset-4">
        Back to sign in
      </Link>
    </>
  );
}
