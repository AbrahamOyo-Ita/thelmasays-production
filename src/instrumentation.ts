import type { Instrumentation } from "next";

/** Starts Sentry with the server (D-076). `proxy.ts` runs on Node.js too, so there is no edge setup. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
}

/**
 * PRD section 22: server errors to Sentry. Next calls this for every error thrown while rendering a page, a Route
 * Handler or a Server Action. `cleanEvent` removes the URL, headers and personal data before anything is sent.
 */
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureRequestError } = await import("@sentry/nextjs");
  captureRequestError(...args);
};
