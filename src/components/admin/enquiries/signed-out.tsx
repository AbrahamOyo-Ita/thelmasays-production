import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export function SignedOut() {
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 pb-10 md:px-8">
      <div className="rounded-panel bg-white shadow-panel p-8 text-center">
        <h1 className="font-display text-[1.75rem] leading-tight">Sign in to see enquiries</h1>
        <p className="mt-2 text-small text-grey-700">Your session ended or you are not signed in. Sign in with your staff account to continue.</p>
        <Link href="/admin" className={buttonClass("primary", "md", "mt-6")}>
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
