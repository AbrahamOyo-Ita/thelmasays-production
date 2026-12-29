import type { EmailContent } from "./email-template";

/**
 * FND-ID-01: the sign-in emails Supabase sends. `scripts/setup-supabase-auth.mjs` renders them with the same design
 * as every other email (trusted hrefs: the links are Supabase template tags). One reset template serves staff and
 * customers, because RedirectTo carries the page. No runtime imports, so the script can load this file directly.
 */
const REASON = "You are getting this email because someone used this address on the ThelmaSays website.";

export const AUTH_EMAILS: Record<"confirmation" | "recovery", { subject: string; content: EmailContent }> = {
  confirmation: {
    subject: "Confirm your email for ThelmaSays",
    content: {
      preheader: "One tap to finish setting up your account.",
      status: { tone: "info", label: "Confirm your email" },
      heading: "Welcome to ThelmaSays.",
      paragraphs: ["Tap the button to confirm your email and finish setting up your account. Requests, bookings, tickets and invoices made with this email appear in it automatically."],
      cta: { label: "Confirm my email", href: "{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup" },
      footnote: "This link works once. Did not sign up? You can ignore this email and no account is created.",
      reason: REASON,
    },
  },
  recovery: {
    subject: "Choose a new ThelmaSays password",
    content: {
      preheader: "A link to choose a new password.",
      status: { tone: "warning", label: "Password reset" },
      heading: "Choose a new password.",
      paragraphs: ["Tap the button to set a new password for your ThelmaSays account."],
      cta: { label: "Choose a new password", href: "{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery" },
      footnote: "This link works once and expires soon. Did not ask for this? Ignore this email and your password stays the same.",
      reason: REASON,
    },
  },
};
