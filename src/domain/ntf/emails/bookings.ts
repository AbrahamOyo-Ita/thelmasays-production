import type { EmailMessage } from "@/lib/email";
import { formatDate, formatTime } from "@/lib/time";
import { HELP, PRIVATE_LINK, REASON, first, message, when } from "./shared";

/**
 * PRD section 15, "Customer messages by channel": quote sent, booking confirmed, changes and the reminder before.
 * Sent by the customer mail dispatcher (src/domain/ntf/customer-mail.ts) from committed domain events.
 */

export type BookingKind = "cleaning" | "coaching" | "engagement";

const NOUN: Record<BookingKind, string> = { cleaning: "clean", coaching: "coaching session", engagement: "booking" };

export function quoteSent(a: {
  to: string; name: string; unit: string; reference: string; version: number;
  lines: { label: string; detail?: string; amount: string }[]; total: string; deposit: string | null; expiresAt: Date | null; terms: string | null; statusUrl: string;
}): EmailMessage {
  return message(a.to, `Your quote is ready (${a.reference})`, {
    preheader: `Your quote from ${a.unit}: ${a.total}${a.deposit ? `, with a ${a.deposit} deposit to book` : ""}.`,
    unit: a.unit,
    status: { tone: "warning", label: "Action needed" },
    heading: `Your quote is ready, ${first(a.name)}.`,
    paragraphs: [`Here is your quote from ${a.unit}. Every line is listed below. Accept it online and pay the deposit to secure your date.`],
    items: { lines: a.lines, totals: [...(a.deposit ? [["Deposit to book", a.deposit] as [string, string]] : []), ["Total", a.total]] },
    notice: a.expiresAt ? { tone: "info", text: `This quote is valid until ${formatDate(a.expiresAt)} at ${formatTime(a.expiresAt)}.` } : undefined,
    facts: [["Reference", a.reference], ["Quote", `Version ${a.version}`], ...(a.terms ? [["Terms", a.terms] as [string, string]] : [])],
    cta: { label: "Review and accept my quote", href: a.statusUrl },
    footnote: `Questions about a line? Reply to this email before you accept. ${PRIVATE_LINK}`,
    reason: REASON.request,
  });
}

/** Quote accepted: the deposit invoice is ready. */
export function depositDue(a: { to: string; name: string; unit: string; reference: string; deposit: string; invoiceNumber: string; payUrl: string }): EmailMessage {
  return message(a.to, `Pay your deposit to confirm (${a.reference})`, {
    preheader: `Pay ${a.deposit} to confirm your booking with ${a.unit}.`,
    unit: a.unit,
    status: { tone: "warning", label: "Deposit due" },
    heading: `One step left, ${first(a.name)}.`,
    paragraphs: [`Thank you for accepting your quote. Pay the ${a.deposit} deposit and your booking is confirmed straight away.`],
    facts: [["Reference", a.reference], ["Deposit", a.deposit], ["Invoice", a.invoiceNumber]],
    cta: { label: `Pay ${a.deposit} deposit`, href: a.payUrl },
    footnote: `Pay by card, or by bank transfer and upload your receipt on the same page. ${PRIVATE_LINK}`,
    reason: REASON.booking,
  });
}

export function bookingConfirmed(a: {
  to: string; name: string; unit: string; kind: BookingKind; reference: string; startsAt: Date | null; place: string | null; meetingUrl: string | null; statusUrl: string;
}): EmailMessage {
  const noun = NOUN[a.kind];
  return message(a.to, `Confirmed: your ${noun}${a.startsAt ? ` on ${formatDate(a.startsAt)}` : ""} (${a.reference})`, {
    preheader: a.startsAt ? `${when(a.startsAt)}. We look forward to it.` : "Your booking is confirmed.",
    unit: a.unit,
    status: { tone: "success", label: "Confirmed" },
    heading: `You are booked, ${first(a.name)}.`,
    paragraphs: [
      a.startsAt ? `Your ${noun} with ${a.unit} is confirmed for ${when(a.startsAt)}.` : `Your ${noun} with ${a.unit} is confirmed. We will confirm the time with you shortly.`,
      ...(a.kind === "coaching" && a.meetingUrl ? ["Join from the link below at the start time. It works on a phone or a computer."] : []),
      "We send a reminder the day before.",
    ],
    facts: [["Reference", a.reference], ...(a.startsAt ? [["When", when(a.startsAt)] as [string, string]] : []), ...(a.place ? [["Where", a.place] as [string, string]] : [])],
    cta: a.kind === "coaching" && a.meetingUrl ? { label: "Join my session", href: a.meetingUrl } : { label: "See my booking", href: a.statusUrl },
    secondary: a.kind === "coaching" && a.meetingUrl ? { lead: "Need to change something?", label: "See my booking", href: a.statusUrl } : undefined,
    footnote: `Need to change the date? Use the booking page or reply to this email, and the team will help. ${HELP}`,
    reason: REASON.booking,
  });
}

export function bookingRescheduled(a: { to: string; name: string; unit: string; kind: BookingKind; reference: string; startsAt: Date; statusUrl: string }): EmailMessage {
  return message(a.to, `New time for your ${NOUN[a.kind]} (${a.reference})`, {
    preheader: `Your ${NOUN[a.kind]} is now on ${when(a.startsAt)}.`,
    unit: a.unit,
    status: { tone: "info", label: "Rescheduled" },
    heading: `Your ${NOUN[a.kind]} has moved, ${first(a.name)}.`,
    paragraphs: [`Your ${NOUN[a.kind]} with ${a.unit} is now on ${when(a.startsAt)}. Everything else stays the same.`],
    facts: [["Reference", a.reference], ["New time", when(a.startsAt)]],
    cta: { label: "See my booking", href: a.statusUrl },
    footnote: `Did not ask for this change? Reply to this email straight away. ${HELP}`,
    reason: REASON.booking,
  });
}

export function bookingCancelled(a: { to: string; name: string; unit: string; kind: BookingKind; reference: string; startsAt: Date | null; statusUrl: string }): EmailMessage {
  return message(a.to, `Your ${NOUN[a.kind]} is cancelled (${a.reference})`, {
    preheader: "Your booking is cancelled. Any refund due is handled under the booking policy.",
    unit: a.unit,
    status: { tone: "neutral", label: "Cancelled" },
    heading: `Your ${NOUN[a.kind]} is cancelled.`,
    paragraphs: [
      `Your ${NOUN[a.kind]} with ${a.unit}${a.startsAt ? ` on ${when(a.startsAt)}` : ""} is cancelled.`,
      "Any refund due is handled under our booking and refund policy, and we email you when it is sent.",
    ],
    facts: [["Reference", a.reference]],
    cta: { label: "See my booking", href: a.statusUrl },
    footnote: `Did not expect this? Reply to this email and we will look into it. ${HELP}`,
    reason: REASON.booking,
  });
}

/** The reminder 24 hours before (all bookings) and 1 hour before (coaching). */
export function bookingReminder(a: {
  to: string; name: string; unit: string; kind: BookingKind; reference: string; startsAt: Date; hoursBefore: 24 | 1; place: string | null; meetingUrl: string | null; statusUrl: string;
}): EmailMessage {
  const soon = a.hoursBefore === 1;
  const noun = NOUN[a.kind];
  return message(a.to, soon ? `Starting at ${formatTime(a.startsAt)}: your ${noun}` : `Tomorrow: your ${noun} at ${formatTime(a.startsAt)}`, {
    preheader: `${when(a.startsAt)}${a.place ? `, ${a.place}` : ""}.`,
    unit: a.unit,
    status: { tone: "info", label: soon ? "Starting soon" : "Tomorrow" },
    heading: soon ? `See you at ${formatTime(a.startsAt)}, ${first(a.name)}.` : `A quick reminder, ${first(a.name)}.`,
    paragraphs: [
      soon ? `Your ${noun} with ${a.unit} starts at ${formatTime(a.startsAt)}.` : `Your ${noun} with ${a.unit} is tomorrow, ${when(a.startsAt)}.`,
      ...(a.meetingUrl ? ["Join from the link below. It works on a phone or a computer."] : []),
    ],
    facts: [["Reference", a.reference], ["When", when(a.startsAt)], ...(a.place ? [["Where", a.place] as [string, string]] : [])],
    cta: a.meetingUrl ? { label: "Join my session", href: a.meetingUrl } : { label: "See my booking", href: a.statusUrl },
    footnote: `Running late or need to move it? Reply to this email as early as you can. ${HELP}`,
    reason: REASON.booking,
  });
}

/** CLN-011: after the job, ask how it went. The review form is on the private status page. */
export function serviceCompleted(a: { to: string; name: string; unit: string; kind: BookingKind; reference: string; reviewUrl: string }): EmailMessage {
  return message(a.to, `How did we do? (${a.reference})`, {
    preheader: "One tap to rate your experience. It takes a minute.",
    unit: a.unit,
    status: { tone: "success", label: "Completed" },
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: [`Your ${NOUN[a.kind]} with ${a.unit} is complete. Tell us how it went: your rating goes straight to the manager and helps the team get better.`],
    facts: [["Reference", a.reference]],
    cta: { label: "Rate my experience", href: a.reviewUrl },
    footnote: `Something not right? You can raise it from the same page, or reply to this email, and a manager follows up. ${PRIVATE_LINK}`,
    reason: REASON.booking,
  });
}
