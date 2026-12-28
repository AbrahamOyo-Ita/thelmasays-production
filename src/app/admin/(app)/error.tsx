"use client";

import { useReportBoundaryError } from "@/components/error-reporter";
import { Button } from "@/components/ui/button";

/** Any admin screen without its own boundary: a calm retry, and the error goes to the technical admin. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useReportBoundaryError(error);
  return (
    <div className="mx-auto max-w-xl pt-10 pb-10">
      <div role="alert" className="rounded-card bg-danger-50 p-8 text-center">
        <h1 className="font-display text-[1.75rem] leading-tight">This screen did not load</h1>
        <p className="mt-2 text-small text-grey-700">Check your connection, then try again. The technical admin has been told.</p>
        {error.digest && <p className="mt-2 text-micro text-grey-500">Reference {error.digest}</p>}
        <Button className="mt-6" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
