"use client";

import { useReportBoundaryError } from "@/components/error-reporter";
import { Button } from "@/components/ui/button";

export default function EnquiriesError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useReportBoundaryError(error);
  return (
    <div className="mx-auto max-w-xl pt-10 pb-10">
      <div role="alert" className="rounded-card bg-danger-50 p-8 text-center">
        <h1 className="font-display text-[1.75rem] leading-tight">We could not load enquiries</h1>
        <p className="mt-2 text-small text-grey-700">Check your connection, then try again. If it keeps happening, tell the technical admin.</p>
        <Button className="mt-6" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
