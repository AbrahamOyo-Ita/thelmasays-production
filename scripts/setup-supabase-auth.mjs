// Applies the Supabase Auth settings in docs/SUPABASE-SETUP.md through the Management API.
// Usage: pnpm setup:auth [--check]   Reads .env. Never prints a secret.
import { existsSync, readFileSync } from "node:fs";
// D-077: the sign-in emails use the same design as every other email. Node 24 loads these TypeScript files directly.
import { renderEmailHtml } from "../src/lib/email-template.ts";
import { AUTH_EMAILS } from "../src/lib/auth-email-content.ts";

const env = {};
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
Object.assign(env, process.env);

const check = process.argv.includes("--check");
const token = env.SUPABASE_ACCESS_TOKEN;
const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co/.exec(env.NEXT_PUBLIC_SUPABASE_URL ?? "")?.[1];
if (!ref) { console.error("NEXT_PUBLIC_SUPABASE_URL is missing or malformed in .env."); process.exit(2); }
if (!token) { console.error("Add SUPABASE_ACCESS_TOKEN to .env. Create one at https://supabase.com/dashboard/account/tokens"); process.exit(2); }

// The live address: AUTH_SITE_URL when set (the Netlify address until a domain is bought, D-079), else the domain.
const LIVE = (env.AUTH_SITE_URL || "https://thelmasays.com").replace(/\/+$/, "");
const origins = [...new Set([LIVE, "https://thelmasays.com", "https://www.thelmasays.com", "https://thelmasays.netlify.app", "http://localhost:3000"])];
// Supabase fills the {{ }} tags, so these links are trusted as written.
const authHtml = (k) => renderEmailHtml(AUTH_EMAILS[k].content, { trustedHrefs: true, siteUrl: LIVE });

// Groups are sent separately, so a setting the plan does not include never blocks the rest.
const groups = {
  "Sign-in rules": {
    disable_signup: false,
    external_email_enabled: true,
    external_phone_enabled: false,
    external_anonymous_users_enabled: false,
    mailer_autoconfirm: false,
    password_min_length: 10,
  },
  "Two-step sign-in": { mfa_totp_enroll_enabled: true, mfa_totp_verify_enabled: true },
  "Site and redirect URLs": {
    site_url: LIVE,
    uri_allow_list: origins.flatMap((o) => [`${o}/admin/auth/confirm**`, `${o}/account/auth/confirm**`]).join(","),
  },
  "Email templates": {
    mailer_subjects_confirmation: AUTH_EMAILS.confirmation.subject,
    mailer_templates_confirmation_content: authHtml("confirmation"),
    mailer_subjects_recovery: AUTH_EMAILS.recovery.subject,
    mailer_templates_recovery_content: authHtml("recovery"),
  },
  "Leaked-password protection (paid plans)": { password_hibp_enabled: true },
  "12 hour inactivity limit (paid plans)": { sessions_inactivity_timeout: 12 },
};
const from = /^(?:(.*?)\s*<)?([^<>\s]+@[^<>\s]+)>?$/.exec(env.EMAIL_FROM ?? "");
// Same provider as the app (src/lib/email.ts): SMTP, such as Gmail with an app password, wins over Resend.
if (from && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
  groups[`Email sending through ${env.SMTP_HOST}`] = {
    smtp_host: env.SMTP_HOST, smtp_port: String(env.SMTP_PORT || 465), smtp_user: env.SMTP_USER, smtp_pass: env.SMTP_PASS,
    smtp_admin_email: from[2], smtp_sender_name: from[1] || "ThelmaSays",
  };
} else if (from && env.RESEND_API_KEY) {
  groups["Email sending through Resend"] = {
    smtp_host: "smtp.resend.com", smtp_port: "465", smtp_user: "resend", smtp_pass: env.RESEND_API_KEY,
    smtp_admin_email: from[2], smtp_sender_name: from[1] || "ThelmaSays",
  };
} else console.log("- Email sending: skipped until EMAIL_FROM and a provider (SMTP_* or RESEND_API_KEY) are set");

async function api(method, body) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const current = await api("GET");
if (!current.ok) { console.error(`Supabase refused the request (${current.status}). Check the access token.`); process.exit(1); }
// The API never returns the SMTP password in clear, so it cannot be compared.
const differs = (want, have) => Object.keys(want).filter((k) => k !== "smtp_pass" && String(want[k]) !== String(have[k]));

let failed = 0;
for (const [name, want] of Object.entries(groups)) {
  const diff = differs(want, current.data);
  if (!diff.length) { console.log(`✓ ${name}: already set`); continue; }
  if (check) { console.log(`• ${name}: would change ${diff.join(", ")}`); continue; }
  const r = await api("PATCH", want);
  const left = r.ok ? differs(want, r.data) : [];
  if (r.ok && !left.length) console.log(`✓ ${name}: applied`);
  else {
    if (!name.includes("paid plans")) failed++;
    console.log(`✗ ${name}: ${r.ok ? `did not keep ${left.join(", ")}` : `${r.status} ${r.data.message ?? ""}`}`);
  }
}
process.exit(failed ? 1 : 0);
