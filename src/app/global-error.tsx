"use client";

import { useReportBoundaryError } from "@/components/error-reporter";

/** Last resort when the root layout itself fails. Plain HTML and inline styles: nothing else may be loaded. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useReportBoundaryError(error);
  return (
    <html lang="en-NG">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", color: "#111113", background: "#FAF8F9" }}>
        <main style={{ maxWidth: 560, margin: "0 auto", padding: "96px 24px" }}>
          <h1 style={{ fontSize: 36, lineHeight: 1.1, margin: 0 }}>Something went wrong.</h1>
          <p style={{ fontSize: 18, lineHeight: 1.6, color: "#3A3A3F" }}>The site could not load. Try again in a moment.</p>
          <button onClick={reset} style={{ minHeight: 48, padding: "0 24px", borderRadius: 6, border: 0, background: "#6D1A33", color: "#fff", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
