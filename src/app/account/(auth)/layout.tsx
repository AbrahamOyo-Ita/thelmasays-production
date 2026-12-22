import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/public/wordmark";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Customer sign-in screens: one task each, the brand on the side. */
export default function AccountAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh bg-white text-grey-950 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="on-dark relative hidden overflow-hidden bg-burgundy-900 p-12 text-white lg:flex lg:flex-col">
        <Link href="/" aria-label="ThelmaSays home">
          <Wordmark tone="light" />
        </Link>
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-1/3 size-[28rem] rounded-full bg-burgundy-700/40 blur-3xl" />
        <p className="relative mt-auto max-w-md font-display text-[3rem] leading-[1.05] tracking-[-0.02em]">
          Your requests, payments and seats, <em className="serif-em text-pink-300">in one place.</em>
        </p>
        <ul className="relative mt-8 flex flex-col gap-3 text-small text-pink-100">
          <li>Follow every request from received to confirmed.</li>
          <li>Pay an invoice in two taps, by card or transfer.</li>
          <li>See your training seats and updates as they happen.</li>
        </ul>
      </aside>
      <main id="main" className="flex flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10 sm:px-10">
        <Link href="/" className="lg:hidden" aria-label="ThelmaSays home">
          <Wordmark />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
