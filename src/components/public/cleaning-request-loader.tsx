"use client";

import dynamic from "next/dynamic";

/** The form reads local storage in its first render, so it renders on the client only. The page H1 stays server-rendered. */
export const CleaningRequestLoader = dynamic(() => import("./cleaning-request-form").then((m) => m.CleaningRequestForm), {
  ssr: false,
  loading: () => (
    <div className="mx-auto max-w-2xl" role="status" aria-busy="true" aria-label="Loading the request form">
      <div className="mb-10 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1 rounded-pill bg-grey-200" />
        ))}
      </div>
      <div className="h-10 w-2/3 rounded-input bg-grey-100" />
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-card bg-grey-100" />
        ))}
      </div>
    </div>
  ),
});
