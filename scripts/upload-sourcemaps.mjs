#!/usr/bin/env node
/**
 * D-076: readable production stack traces. Runs after `next build` and sends the server's source maps to Sentry.
 * Server files only: tagging browser files would add code to every chunk and break the 150 KiB budget (D-075).
 * Does nothing without SENTRY_AUTH_TOKEN, and a failed upload never fails a deployment.
 */
import { spawnSync } from "node:child_process";

if (!process.env.SENTRY_AUTH_TOKEN) {
  console.log("Sentry source maps: skipped, SENTRY_AUTH_TOKEN is not set.");
  process.exit(0);
}
const release = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.COMMIT_REF; // Vercel or Netlify
const { status } = spawnSync(
  "sentry",
  ["sourcemap", "upload", "thr3creates/thelmasays-production", ".next/server", ...(release ? ["--release", release] : [])],
  { stdio: "inherit", timeout: 300_000 },
);
if (status !== 0) console.warn("Sentry source maps: upload failed. The site still works, but new stack traces will be minified.");
