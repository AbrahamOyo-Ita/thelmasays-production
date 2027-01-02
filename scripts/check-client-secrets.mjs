#!/usr/bin/env node
/**
 * SEC-01: fail if server-only secrets appear in anything shipped to the browser.
 * Scans .next/static (client bundles) and public/ for the literal values of server env vars
 * and for well-known secret patterns.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const SERVER_ONLY = ["SUPABASE_SERVICE_ROLE_KEY", "VAPID_PRIVATE_KEY", "PAYSTACK_SECRET_KEY", "PAYSTACK_WEBHOOK_SECRET", "RESEND_API_KEY", "GUEST_TOKEN_SECRET", "DATABASE_URL", "CRON_SECRET", "SENTRY_AUTH_TOKEN", "SMTP_PASS"];
const PATTERNS = [
  { name: "Paystack secret key", re: /sk_(live|test)_[0-9a-zA-Z]{20,}/ },
  { name: "Resend API key", re: /re_[0-9a-zA-Z]{8,}_[0-9a-zA-Z]{16,}/ },
  { name: "Supabase service_role JWT", re: /eyJ[\w-]+\.[\w-]*c2VydmljZV9yb2xl[\w-]*\.[\w-]+/ },
  { name: "VAPID_PRIVATE_KEY identifier", re: /VAPID_PRIVATE_KEY/ },
  { name: "SUPABASE_SERVICE_ROLE_KEY identifier", re: /SUPABASE_SERVICE_ROLE_KEY/ },
  { name: "Sentry auth token", re: /sntry[su]_[0-9a-zA-Z+/=_-]{20,}/ },
  { name: "Postgres connection string", re: /postgres(ql)?:\/\/[^\s"'`]+:[^\s"'`@]+@/ },
];

// Load env values from process.env and .env.local (CI injects real values at build time).
const env = { ...process.env };
for (const f of [".env.local", ".env.production.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
const values = SERVER_ONLY.map((k) => [k, env[k]]).filter(([, v]) => v && v.length >= 12);

const roots = (process.argv.slice(2).length ? process.argv.slice(2) : [".next/static", "public"]).filter(existsSync);
if (!roots.length) {
  console.error("Nothing to scan. Run `pnpm build` first.");
  process.exit(1);
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(js|mjs|cjs|html|json|txt|map|css|webmanifest)$/.test(name)) yield p;
  }
}

const hits = [];
let files = 0;
for (const root of roots) {
  for (const file of walk(root)) {
    files++;
    const text = readFileSync(file, "utf8");
    for (const [k, v] of values) if (text.includes(v)) hits.push(`${file}: value of ${k}`);
    for (const { name, re } of PATTERNS) if (re.test(text)) hits.push(`${file}: ${name}`);
  }
}
if (hits.length) {
  console.error("✗ Server secrets found in client-facing files:\n" + hits.map((h) => `  ${h}`).join("\n"));
  process.exit(1);
}
console.log(`✓ No server secrets in ${files} client-facing files (${values.length} secret values checked).`);
