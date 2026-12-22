import Link from "next/link";
import { Wordmark } from "@/components/public/wordmark";

/** Sign-in screens: calm, single task, no admin chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh bg-white text-ui text-grey-950 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="on-dark relative hidden overflow-hidden bg-burgundy-900 p-12 text-white lg:flex lg:flex-col">
        <Wordmark tone="light" />
        <p className="mt-auto max-w-md font-display text-[3rem] leading-[1.05] tracking-[-0.02em]">
          Every enquiry, booking and payment, <em className="serif-em text-pink-300">in one place.</em>
        </p>
        <p className="mt-6 text-small text-pink-100">ThelmaSays Business. Staff only.</p>
      </aside>
      <main id="main" className="flex flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10 sm:px-10">
        <Link href="/admin" className="lg:hidden">
          <Wordmark />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
