#!/usr/bin/env node
/**
 * Browser tests submit real forms, so they must never reach a connected database, email or payment account, whatever
 * .env holds. This runs Next with those keys blank, which puts the site in demo mode (what the tests expect).
 *
 *   node scripts/demo-site.mjs build          build a demo site
 *   node scripts/demo-site.mjs start -p 3100  serve it (Playwright does this)
 *
 * NEXT_PUBLIC_ values are fixed at build time, so `start` refuses a build that was made with Supabase connected.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Next never overwrites a variable that is already set, even to an empty string, so blanks beat .env. */
export const BLANK = Object.fromEntries(
  [
    "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ACCESS_TOKEN", "DATABASE_URL", "DIRECT_URL",
    "RESEND_API_KEY", "SMTP_HOST", "SMTP_USER", "SMTP_PASS", "PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET", "SENTRY_DSN", "SENTRY_AUTH_TOKEN",
  ].map((key) => [key, ""]),
);

/** next.config.ts adds the Supabase origin to connect-src, so the built headers show whether it was connected. */
export function builtWithSupabase(routesManifest) {
  const policies = JSON.parse(routesManifest).headers.flatMap((h) => h.headers).filter((h) => h.key === "Content-Security-Policy");
  if (!policies.length) return true; // Cannot tell, so do not risk it.
  return policies.some((h) => /connect-src[^;]*https?:/.test(h.value));
}

function main([command, ...args]) {
  if (command !== "build" && command !== "start") {
    console.error("Usage: node scripts/demo-site.mjs build | start [-p port]");
    process.exit(2);
  }
  if (command === "start") {
    const manifest = ".next/routes-manifest.json";
    if (!existsSync(manifest) || builtWithSupabase(readFileSync(manifest, "utf8"))) {
      console.error("Browser tests stopped: this build is missing or connected to a real Supabase project. Run `pnpm build:demo`, then try again.");
      process.exit(1);
    }
  }
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", command, ...args], { stdio: "inherit", env: { ...process.env, ...BLANK } });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("error", (e) => { console.error(e.message); process.exit(1); });
  child.on("exit", (code) => process.exit(code ?? 1));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
