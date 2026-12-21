"use client";

import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="pt-10"><div role="alert" className="rounded-card bg-danger-50 p-8">
    <h1 className="font-display text-[1.75rem]">We could not load production projects</h1>
    <p className="mt-2 text-small text-grey-700">Check your connection and try again.</p>
    <Button type="button" className="mt-5" onClick={reset}>Try again</Button>
  </div></div>;
}
