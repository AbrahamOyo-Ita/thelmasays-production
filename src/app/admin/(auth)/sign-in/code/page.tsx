import type { Metadata } from "next";
import Link from "next/link";
import { NotConnectedNotice } from "@/components/admin/auth/not-connected";
import { CodeForm } from "@/components/admin/auth/forms";
import { safeNext } from "@/lib/auth/gate";
import { authConfigured } from "@/lib/supabase/config";
import { signOutAction } from "../../actions";
import { AuthHeading, one, type Search } from "../../heading";

export const metadata: Metadata = { title: "Enter your code" };

export default async function CodePage({ searchParams }: { searchParams: Promise<Search> }) {
  const next = safeNext(one((await searchParams).next));
  return (
    <>
      {!authConfigured() && <NotConnectedNotice />}
      <AuthHeading title="Enter your code" lead="Two-step verification keeps payments and private records safe." />
      <CodeForm next={next} />
      <div className="mt-6 flex flex-col items-center gap-1 text-small">
        <p className="text-grey-700">Lost your phone? Ask Thelma or the technical admin to reset your two-step verification.</p>
        <form action={signOutAction}>
          <button type="submit" className="min-h-11 font-semibold text-burgundy-700 underline-offset-4 hover:underline">
            Sign in as someone else
          </button>
        </form>
        <Link href="/admin/sign-in/forgot" className="sr-only">
          Forgot your password?
        </Link>
      </div>
    </>
  );
}
