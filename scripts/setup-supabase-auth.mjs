// Applies the Supabase Auth settings in docs/SUPABASE-SETUP.md through the Management API.
// Usage: pnpm setup:auth [--check]   Reads .env. Never prints a secret.
import { existsSync, readFileSync } from "node:fs";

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

const LIVE = "https://thelmasays.com";
const origins = [LIVE, "https://www.thelmasays.com", "https://thelmasays-staging.vercel.app", "http://localhost:3000"];
const button = (type, label) =>
  `<p style="margin:24px 0"><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=${type}" style="background:#6D1A33;color:#ffffff;padding:14px 28px;border-radius:999px;text-decoration:none;font-weight:600">${label}</a></p>`;
const email = (title, body, action, note) =>
  `<div style="font-family:Helvetica,Arial,sans-serif;color:#111113;font-size:16px;line-height:1.6;max-width:520px"><h1 style="font-size:24px">${title}</h1><p>${body}</p>${action}<p style="color:#6E6E75;font-size:14px">${note}</p></div>`;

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
    mailer_subjects_confirmation: "Confirm your email for ThelmaSays",
    mailer_templates_confirmation_content: email("Confirm your email", "Tap the button to finish setting up your ThelmaSays account.", button("signup", "Confirm my email"), "Did not ask for this? You can ignore this email."),
    mailer_subjects_recovery: "Choose a new ThelmaSays password",
    mailer_templates_recovery_content: email("Choose a new password", "Tap the button to set a new password for your ThelmaSays account.", button("recovery", "Choose a new password"), "Did not ask for this? Ignore this email and your password stays the same."),
  },
  "Leaked-password protection (paid plans)": { password_hibp_enabled: true },
  "12 hour inactivity limit (paid plans)": { sessions_inactivity_timeout: 12 },
};
const from = /^(?:(.*?)\s*<)?([^<>\s]+@[^<>\s]+)>?$/.exec(env.EMAIL_FROM ?? "");
if (env.RESEND_API_KEY && from) {
  groups["Email sending through Resend"] = {
    smtp_host: "smtp.resend.com", smtp_port: "465", smtp_user: "resend", smtp_pass: env.RESEND_API_KEY,
    smtp_admin_email: from[2], smtp_sender_name: from[1] || "ThelmaSays",
  };
} else console.log("- Email sending: skipped until RESEND_API_KEY and EMAIL_FROM are set");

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
