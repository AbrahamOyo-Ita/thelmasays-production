import type { EmailMessage, SendEmail } from "@/lib/email";

/**
 * D-072, D-077: every email is built in ./emails (one pure function per scenario). Sent best effort after the record is
 * saved: a request, booking or payment never fails because its email could not be sent.
 */
export * from "./emails";

/** Best effort: logs the failure code only (the message holds personal details) and never throws. */
export async function sendConfirmation(send: SendEmail, m: EmailMessage): Promise<void> {
  try {
    await send(m);
  } catch (e) {
    console.error("confirmation email failed", (e as { code?: string }).code ?? "unknown");
  }
}
