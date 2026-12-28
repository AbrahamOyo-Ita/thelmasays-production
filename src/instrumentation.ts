import type { Instrumentation } from "next";

/**
 * PRD section 22: server errors to Sentry. Next calls this for every error thrown while rendering a page, a Route
 * Handler or a Server Action. Only the route pattern and kind are sent (never the URL query or request body), and
 * alertTech scrubs the message.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { alertTech } = await import("@/lib/alert");
  const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest: unknown }).digest) : "";
  await alertTech("request", error, {
    route: context.routePath,
    kind: context.routeType,
    method: request.method,
    ...(digest ? { digest } : {}),
  });
};
