import * as Sentry from "@sentry/nextjs";
import { cleanEvent, cleanLog, cleanSpan } from "@/lib/sentry-privacy";
import { deployEnv, hosted } from "@/lib/deploy-env";

/**
 * Sentry on the server only (D-076): errors, traces and logs. There is no browser SDK, because public pages have
 * under 6 KiB of JavaScript to spare (D-075); browser errors arrive through /api/errors instead.
 * Without SENTRY_DSN nothing starts and nothing is sent.
 */
const dsn = process.env.SENTRY_DSN;
const onHost = hosted();

if (dsn) {
  Sentry.init({
    dsn,
    environment: deployEnv(),
    // Every request locally, one in ten on the host (Vercel or Netlify).
    tracesSampleRate: onHost ? 0.1 : 1,
    // Hostnames identify a developer's own computer.
    serverName: onHost ? "hosted" : "local",
    // Collect as little as possible, then scrub what is left.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    maxBreadcrumbs: 0,
    // Trace headers are never added to calls to Paystack, Resend or Supabase, nor accepted from strangers.
    tracePropagationTargets: [],
    strictTraceContinuation: true,
    integrations: [Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })],
    beforeSend: cleanEvent,
    beforeSendSpan: cleanSpan,
    beforeSendLog: cleanLog,
  });
}
