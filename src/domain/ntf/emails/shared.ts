import { renderEmailHtml, renderEmailText, type EmailContent } from "@/lib/email-template";
import type { EmailMessage } from "@/lib/email";
import { site } from "@/lib/site";
import { formatDate, formatTime } from "@/lib/time";

/**
 * D-077: every email the platform sends is built here as a pure function (unit tested, previewed at /design/emails),
 * from one design (src/lib/email-template.ts). Senders pass only references, names and amounts already shown to the
 * person; nothing private about anyone else.
 */

export const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "there";

export function message(to: string, subject: string, c: EmailContent): EmailMessage {
  return { to, subject, text: renderEmailText(c), html: renderEmailHtml(c, { siteUrl: site.url, contactEmail: site.email }) };
}

/** "Fri 18 Dec 2026, 2:00 PM" in Lagos time. */
export const when = (d: Date) => `${new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Africa/Lagos" }).format(d)} ${formatDate(d)}, ${formatTime(d)}`;

/**
 * COA-008 / FND-ID-03: an account with the same email claims this record once the email is verified
 * (crm.fn_claim_my_records, D-037). Never by name.
 */
export const ACCOUNT_INVITE = {
  lead: "Want every request, booking and invoice in one place? Create a free account with this email address.",
  label: "Create my account",
  href: `${site.url}/account/sign-up`,
};

export const PRIVATE_LINK = "This link is private to you, so please do not forward it. Did not make this request? You can ignore this email.";

export const REASON = {
  request: "You are getting this email because you sent a request on the ThelmaSays website.",
  booking: "You are getting this email because you have a booking with ThelmaSays.",
  payment: "You are getting this email because a payment was made on a ThelmaSays invoice in your name.",
  ticket: "You are getting this email because tickets were booked in your name on the ThelmaSays website.",
  application: "You are getting this email because you applied on the ThelmaSays website.",
  staff: "You are getting this email because you are on the ThelmaSays team.",
  account: "You are getting this email because someone used this address on the ThelmaSays website.",
};

/** The help line every customer email ends with. */
export const HELP = "Questions? Reply to this email and a person on the team will answer.";
