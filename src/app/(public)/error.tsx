"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Public pages: a failure shows a calm next step, never a stack trace. */
export default function PublicError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("public page error", error.digest ?? "no digest");
  }, [error]);
  return (
    <section className="container-x pt-16 pb-[var(--section-y)] md:pt-28">
      <p className="eyebrow text-grey-500">Something went wrong</p>
      <h1 className="mt-6 max-w-[18ch] text-h1 text-grey-950">This page did not load.</h1>
      <p className="mt-6 max-w-[36rem] text-lead text-grey-700">Try again in a moment. If it keeps happening, message us and we will sort it out.</p>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Button size="lg" onClick={reset}>Try again</Button>
        <Link href="/contact" className="inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">Contact us</Link>
      </div>
      {error.digest && <p className="mt-8 text-micro text-grey-500">Reference {error.digest}</p>}
    </section>
  );
}
