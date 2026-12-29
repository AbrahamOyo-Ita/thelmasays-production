import "server-only";
import { DomainError } from "@/lib/db/errors";
import { brandPlainText } from "@/lib/email-template";

/** `html` is optional: without it the text is wrapped in the branded template (D-072). */
export type EmailMessage = { to: string; subject: string; text: string; html?: string };
/** Resolves with the provider's message id when it gives one (PRD section 15: every send logs its provider ID). */
export type SendEmail = (m: EmailMessage) => Promise<string | null | void>;

export type EmailProvider = "resend" | "smtp";

/**
 * D-077: two ways to send. Resend (API key, needs a verified domain to send to anyone) or any SMTP server, such as a
 * Gmail account with an app password, which works before a domain is bought. SMTP wins when both are set.
 */
export function emailProvider(): EmailProvider | null {
  if (!process.env.EMAIL_FROM) return null;
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) return "smtp";
  if (process.env.RESEND_API_KEY) return "resend";
  return null;
}

export function emailConfigured(): boolean {
  return emailProvider() !== null;
}

const replyTo = () => process.env.EMAIL_REPLY_TO || undefined;

/** Server only: keys and passwords never reach the client (SEC-01). */
export const sendEmail: SendEmail = async ({ to, subject, text, html }) => {
  const provider = emailProvider();
  if (!provider) {
    throw new DomainError("SERVICE_UNAVAILABLE", "Email is not set up yet. Ask the technical admin to add EMAIL_FROM and either RESEND_API_KEY or the SMTP settings.");
  }
  const body = { to, subject, text, html: html ?? brandPlainText(subject, text) };
  return provider === "smtp" ? sendSmtp(body) : sendResend(body);
};

async function sendResend(m: Required<EmailMessage>): Promise<string | null> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html, reply_to: replyTo() }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) throw new DomainError("SERVICE_UNAVAILABLE", "The email could not be sent.");
  const json = (await res.json().catch(() => null)) as { id?: unknown } | null;
  return typeof json?.id === "string" ? json.id : null;
}

type Transport = { sendMail: (o: Record<string, unknown>) => Promise<{ messageId?: string }> };
let transport: Promise<Transport> | null = null;

/** One pooled connection per server instance. Port 465 is TLS from the start; 587 upgrades with STARTTLS. */
function smtp(): Promise<Transport> {
  transport ??= import("nodemailer").then(({ default: nodemailer }) => {
    const port = Number(process.env.SMTP_PORT || 465);
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true, maxConnections: 2, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
    }) as unknown as Transport;
  });
  return transport;
}

async function sendSmtp(m: Required<EmailMessage>): Promise<string | null> {
  try {
    const info = await (await smtp()).sendMail({ from: process.env.EMAIL_FROM, to: m.to, replyTo: replyTo(), subject: m.subject, text: m.text, html: m.html });
    return info.messageId ?? null;
  } catch {
    // Never echo the server's reply: it can include the address. The caller logs a code only.
    transport = null;
    throw new DomainError("SERVICE_UNAVAILABLE", "The email could not be sent.");
  }
}
