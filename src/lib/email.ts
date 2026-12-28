import "server-only";
import { DomainError } from "@/lib/db/errors";
import { brandPlainText } from "@/lib/email-template";

/** `html` is optional: without it the text is wrapped in the branded template (D-071). */
export type EmailMessage = { to: string; subject: string; text: string; html?: string };
export type SendEmail = (m: EmailMessage) => Promise<void>;

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Resend over HTTPS. Server only: the API key never reaches the client (SEC-01). */
export const sendEmail: SendEmail = async ({ to, subject, text, html }) => {
  if (!emailConfigured()) {
    throw new DomainError("SERVICE_UNAVAILABLE", "Email is not set up yet. Ask the technical admin to add RESEND_API_KEY and EMAIL_FROM.");
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text, html: html ?? brandPlainText(subject, text) }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) throw new DomainError("SERVICE_UNAVAILABLE", "The email could not be sent.");
};
