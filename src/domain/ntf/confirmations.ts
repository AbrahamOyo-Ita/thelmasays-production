import { renderEmailHtml, renderEmailText, type EmailContent } from "@/lib/email-template";
import type { EmailMessage, SendEmail } from "@/lib/email";
import { site } from "@/lib/site";

/**
 * D-071: the customer's copy of what they just sent. Every public request gets one, with its reference and a private
 * status link. Built here as pure functions (unit tested), sent best effort after the request is saved: a request
 * never fails because its confirmation could not be sent.
 */

const first = (name: string) => name.trim().split(/\s+/)[0] ?? "there";

function message(to: string, subject: string, c: EmailContent): EmailMessage {
  return { to, subject, text: renderEmailText(c), html: renderEmailHtml(c) };
}

/**
 * COA-008 / FND-ID-03: an account with the same email claims this record once the email is verified
 * (crm.fn_claim_my_records, D-037). Never by name.
 */
const ACCOUNT_INVITE = {
  lead: "Want every request, booking and invoice in one place? Create a free account with this email address.",
  label: "Create my account",
  href: `${site.url}/account/sign-up`,
};

const STATUS_FOOTNOTE = "The link works for 90 days and only for you, so do not forward it. Did not make this request? Ignore this email.";

export function cleaningRequestReceived(a: { to: string; name: string; reference: string; statusUrl: string; outOfArea: boolean }): EmailMessage {
  return message(a.to, `We have your cleaning request (${a.reference})`, {
    preheader: "A manager reviews it and sends your quote.",
    heading: `Thank you, ${first(a.name)}. We have your request.`,
    paragraphs: [
      "A manager reviews it and sends your quote, usually within one working day.",
      ...(a.outOfArea ? ["Your address is outside our usual service areas. We will confirm whether we can reach you in your quote."] : []),
      "Nothing is booked or charged until you accept the quote.",
    ],
    facts: [["Reference", a.reference], ["Service", "Crystal Clean"]],
    cta: { label: "See my request", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: STATUS_FOOTNOTE,
  });
}

export function engagementRequestReceived(a: {
  to: string; name: string; reference: string; unit: "speaking" | "compere"; eventName: string; statusUrl: string;
}): EmailMessage {
  const what = a.unit === "compere" ? "host" : "speak at";
  return message(a.to, `We have your request for Thelma (${a.reference})`, {
    preheader: "Thelma's team checks her diary and replies with a clear quote.",
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: [
      `We have your request for Thelma to ${what} ${a.eventName}. Her team checks the date in her diary and replies with a clear quote.`,
      "The date is not held until you accept the quote and pay the deposit.",
    ],
    facts: [["Reference", a.reference], ["Event", a.eventName]],
    cta: { label: "See my request", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: STATUS_FOOTNOTE,
  });
}

export function productionBriefReceived(a: { to: string; name: string; reference: string; statusUrl: string }): EmailMessage {
  return message(a.to, `We have your production brief (${a.reference})`, {
    preheader: "The ThelmaSays Productions team reads every brief.",
    heading: `Thank you, ${first(a.name)}. Your brief is in.`,
    paragraphs: [
      "The ThelmaSays Productions team reads every brief and replies with questions or a quote.",
      "You can add files or check progress from the link below.",
    ],
    facts: [["Reference", a.reference], ["Service", "ThelmaSays Productions"]],
    cta: { label: "See my brief", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: STATUS_FOOTNOTE,
  });
}

export function coachingEnquiryReceived(a: { to: string; name: string; reference: string; statusUrl: string }): EmailMessage {
  return message(a.to, `We have your coaching enquiry (${a.reference})`, {
    preheader: "Thelma's team will be in touch to arrange your session.",
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: ["We have your coaching enquiry. Thelma's team will be in touch to arrange a time that works for you."],
    facts: [["Reference", a.reference], ["Service", "Coaching with Thelma"]],
    cta: { label: "See my enquiry", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: STATUS_FOOTNOTE,
  });
}

export function paymentReceived(a: { to: string; name: string; amount: string; invoiceNumber: string; unit: string; invoiceUrl: string }): EmailMessage {
  return message(a.to, `Payment confirmed: ${a.amount} for ${a.invoiceNumber}`, {
    preheader: `${a.unit} has your payment.`,
    heading: `Payment confirmed. Thank you, ${first(a.name)}.`,
    paragraphs: [`${a.unit} has received your card payment of ${a.amount}. Keep this email as your receipt.`],
    facts: [["Amount", a.amount], ["Invoice", a.invoiceNumber], ["Paid to", a.unit]],
    cta: { label: "See my invoice", href: a.invoiceUrl },
    secondary: ACCOUNT_INVITE,
    footnote: "Did not make this payment? Reply to this email straight away.",
  });
}

/** Best effort: logs the failure code only (the message holds personal details) and never throws. */
export async function sendConfirmation(send: SendEmail, m: EmailMessage): Promise<void> {
  try {
    await send(m);
  } catch (e) {
    console.error("confirmation email failed", (e as { code?: string }).code ?? "unknown");
  }
}
