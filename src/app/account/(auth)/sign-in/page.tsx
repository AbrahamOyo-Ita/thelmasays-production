import type { Metadata } from "next";
import { AccountSignInForm } from "@/components/account/auth-forms";
import { AccountHeading, one, type Search } from "@/components/account/heading";
import { FormNotice } from "@/components/admin/auth/bits";
import { safeAccountNext } from "@/lib/auth/customer-gate";

export const metadata: Metadata = { title: "Sign in to your account" };

export default async function AccountSignIn({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  return (
    <>
      <AccountHeading title="Welcome back" lead="Sign in to see your requests, invoices and training seats." />
      {one(q.expired) && (
        <div className="mb-5">
          <FormNotice tone="info" message="That link has expired or was already used. Sign in, or ask for a new link." />
        </div>
      )}
      <AccountSignInForm next={safeAccountNext(one(q.next))} />
    </>
  );
}
