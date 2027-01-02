// Pre-launch check: node scripts/check-env.mjs [path to env file]. Prints which settings are missing or malformed.
// It never prints a value. Run against the production env pulled from Vercel (vercel env pull .env.production.local).
import { readFileSync, existsSync } from "node:fs";

const file = process.argv[2];
const env = { ...process.env };
if (file) {
  if (!existsSync(file)) { console.error(`No file at ${file}`); process.exit(2); }
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const checks = [
  ["NEXT_PUBLIC_SITE_URL", (v) => /^https:\/\/[^/]+$/.test(v), "https origin with no trailing slash"],
  ["NEXT_PUBLIC_SUPABASE_URL", (v) => /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(v), "https://<ref>.supabase.co"],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", (v) => v.length > 30, "the anon or publishable key"],
  ["SUPABASE_SERVICE_ROLE_KEY", (v) => v.length > 30, "the service role or secret key"],
  ["DATABASE_URL", (v) => /^postgres(ql)?:\/\/.+:6543\//.test(v), "transaction pooler URL on port 6543"],
  ["CRON_SECRET", (v) => v.length >= 32, "at least 32 random characters"],
  ["EMAIL_FROM", (v) => /<?[^@\s]+@[^@\s]+>?$/.test(v), "like ThelmaSays <hello@thelmasays.com>"],
  ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", (v) => v.length > 60, "VAPID public key (npx web-push generate-vapid-keys)"],
  ["VAPID_PRIVATE_KEY", (v) => v.length > 30, "VAPID private key"],
  ["LIVE_SITE", (v) => v === "1", "must be 1 on the live site"],
];
const optional = [
  ["PAYSTACK_SECRET_KEY", (v) => /^sk_live_/.test(v), "only if card payments are on; the live site needs sk_live_"],
  ["PAYSTACK_WEBHOOK_SECRET", (v) => v.split(",").every((s) => s.trim().startsWith("whsec_")), "recommended once card payments are on; starts with whsec_"],
  ["SENTRY_DSN", (v) => /^https:\/\//.test(v), "recommended for failure alerts"],
  ["EMAIL_REPLY_TO", (v) => /^[^@\s]+@[^@\s]+$/.test(v), "where customer replies go, if not EMAIL_FROM"],
];

// D-077: one email provider is required. SMTP (for example Gmail with an app password) or Resend.
const smtp = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].filter((k) => env[k]);
const emailBad = [];
if (smtp.length && smtp.length < 3) emailBad.push(`✗ SMTP is half set: add ${["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].filter((k) => !env[k]).join(", ")}`);
else if (smtp.length === 3) {
  if (env.SMTP_PORT && !["465", "587"].includes(env.SMTP_PORT)) emailBad.push("✗ SMTP_PORT looks wrong (465 or 587)");
  if (/gmail\.com$/i.test(env.SMTP_HOST) && env.SMTP_PASS.replace(/\s/g, "").length !== 16) emailBad.push("✗ SMTP_PASS looks wrong (a 16 letter Google app password)");
} else if (!env.RESEND_API_KEY) emailBad.push("✗ No email provider: set RESEND_API_KEY, or SMTP_HOST, SMTP_USER and SMTP_PASS");
else if (!env.RESEND_API_KEY.startsWith("re_")) emailBad.push("✗ RESEND_API_KEY looks wrong (starts with re_)");

let bad = 0;
for (const [k, ok, hint] of checks) {
  const v = env[k];
  if (!v) { console.log(`✗ ${k} is missing (${hint})`); bad++; }
  else if (!ok(v)) { console.log(`✗ ${k} looks wrong (${hint})`); bad++; }
  else console.log(`✓ ${k}`);
}
for (const [k, ok, hint] of optional) {
  const v = env[k];
  console.log(!v ? `- ${k} not set (${hint})` : ok(v) ? `✓ ${k}` : `✗ ${k} looks wrong (${hint})`);
  if (v && !ok(v)) bad++;
}
if (emailBad.length) { for (const m of emailBad) console.log(m); bad += emailBad.length; }
else console.log(`✓ Email provider: ${smtp.length === 3 ? `SMTP (${env.SMTP_HOST})` : "Resend"}`);
if (env.PAYMENTS_PROVIDER === "fake") { console.log("✗ PAYMENTS_PROVIDER=fake must not be set in production"); bad++; }
if (env.PAYSTACK_ALLOW_TEST === "1") { console.log("✗ PAYSTACK_ALLOW_TEST=1 lets public test cards buy real tickets"); bad++; }
if (env.STAGING_NOINDEX === "1") { console.log("✗ STAGING_NOINDEX=1 would hide the live site from search"); bad++; }
console.log(bad ? `\n${bad} setting(s) need attention.` : "\nAll required settings are present.");
process.exit(bad ? 1 : 0);
