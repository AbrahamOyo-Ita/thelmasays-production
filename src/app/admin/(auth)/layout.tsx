import Link from "next/link";
import { Wordmark } from "@/components/public/wordmark";
import { AuthAside } from "@/components/public/auth-aside";

/** Sign-in screens: calm, single task, no admin chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh bg-white text-ui text-grey-950 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <AuthAside top={<Wordmark tone="light" />}>
        <p className="max-w-lg font-display text-[2.5rem] leading-[1.05] tracking-[-0.02em]">
          Every enquiry, booking and payment, <em className="serif-em text-pink-300">in one place.</em>
        </p>
        <p className="mt-5 text-small text-pink-100">ThelmaSays Business. Staff only.</p>
      </AuthAside>
      <main id="main" className="flex flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10 sm:px-10">
        <Link href="/admin" className="lg:hidden">
          <Wordmark />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
