/**
 * Which deployment this is, on Vercel or Netlify: "production", "preview" or "development". Netlify sets CONTEXT
 * (production, deploy-preview, branch-deploy); Vercel sets VERCEL_ENV. Used for Sentry and the fake-payments guard.
 */
export function deployEnv(env: Record<string, string | undefined> = process.env): "production" | "preview" | "development" {
  if (env.VERCEL_ENV === "production" || (env.NETLIFY === "true" && env.CONTEXT === "production")) return "production";
  if (env.VERCEL_ENV || env.NETLIFY === "true") return "preview";
  return "development";
}

/** True on a hosted deployment (not a developer's computer). */
export const hosted = (env: Record<string, string | undefined> = process.env) => deployEnv(env) !== "development";
