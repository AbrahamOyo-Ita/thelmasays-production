"use client";

/**
 * A script that runs while the browser parses the server HTML, before first paint.
 * If React ever renders it in the browser it becomes inert text, because React never runs scripts there and warns about them.
 * Pattern from the Next.js guide "How to prevent flash before hydration".
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
