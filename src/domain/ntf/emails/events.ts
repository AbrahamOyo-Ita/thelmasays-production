import type { EmailMessage } from "@/lib/email";
import type { TicketCard, TicketStyle } from "@/lib/email-template";
import { formatDate, formatTime, TZ } from "@/lib/time";
import { HELP, REASON, first, message, when } from "./shared";

/** EVT-005 to EVT-009 and the vendor emails (EVT-201 to EVT-204). */

export type TicketFacts = {
  style: TicketStyle; host: string; event: string; theme: string | null; startsAt: Date; venue: string | null;
  attendee: string; ticketType: string; reference: string; token: string;
};

const part = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: TZ }).format(d);

export function ticketCard(t: TicketFacts, origin: string): TicketCard {
  return {
    style: t.style, host: t.host, event: t.event, theme: t.theme || undefined,
    day: part(t.startsAt, { day: "numeric" }), month: part(t.startsAt, { month: "short" }),
    weekdayTime: `${part(t.startsAt, { weekday: "long" })}, ${formatTime(t.startsAt)}`,
    venue: t.venue || undefined, attendee: t.attendee, ticketType: t.ticketType, reference: t.reference,
    qrSrc: `${origin}/api/tickets/qr/${encodeURIComponent(t.token)}.gif`, href: `${origin}/t/${encodeURIComponent(t.token)}`,
  };
}

export function ticketsHeld(a: { to: string; name: string; host: string; event: string; startsAt: Date; reference: string; total: string; expiresAt: Date | null; payUrl: string }): EmailMessage {
  return message(a.to, `Your tickets are held (${a.reference})`, {
    preheader: `Pay ${a.total} to keep your tickets for ${a.event}.`,
    unit: a.host,
    status: { tone: "warning", label: "Payment needed" },
    heading: `Your tickets are held, ${first(a.name)}.`,
    paragraphs: [`We are holding your tickets for ${a.event} on ${when(a.startsAt)}. Pay from the button below to keep them.`],
    notice: { tone: "warning", text: a.expiresAt ? `Held until ${formatDate(a.expiresAt)} at ${formatTime(a.expiresAt)}. After that they go back on sale.` : "Held for a short time only. After that they go back on sale." },
    items: { lines: [{ label: `Tickets for ${a.event}`, amount: a.total }], totals: [["To pay", a.total]] },
    facts: [["Order", a.reference]],
    cta: { label: `Pay ${a.total}`, href: a.payUrl },
    footnote: `Paying by bank transfer? Upload your receipt on the same page and the tickets stay yours while we confirm it. ${HELP}`,
    reason: REASON.ticket,
  });
}

/** The buyer gets every ticket in the order; each one is its own designed ticket with a QR code. */
export function ticketsIssued(a: { to: string; name: string; tickets: TicketFacts[]; origin: string; place: string | null }): EmailMessage {
  const t0 = a.tickets[0]!;
  const many = a.tickets.length > 1;
  return message(a.to, many ? `Your ${a.tickets.length} tickets: ${t0.event}` : `Your ticket: ${t0.event}`, {
    preheader: `${when(t0.startsAt)}${t0.venue ? `, ${t0.venue}` : ""}. Show the QR code at the door.`,
    unit: t0.host,
    status: { tone: "success", label: many ? "Tickets confirmed" : "Ticket confirmed" },
    heading: `You are going to ${t0.event}, ${first(a.name)}.`,
    paragraphs: [many ? "Here are your tickets. Each one has its own QR code and works once at the door, so share each ticket only with the person it is for." : "Here is your ticket. Show the QR code at the door: it works once."],
    tickets: a.tickets.map((t) => ticketCard(t, a.origin)),
    facts: [["Order", t0.reference], ["When", when(t0.startsAt)], ...(a.place ? [["Where", a.place] as [string, string]] : [])],
    footnote: `Turn your screen brightness up at the door. Keep the ticket links private: anyone with the link can use the ticket. ${HELP}`,
    reason: REASON.ticket,
  });
}

/** A guest named on someone else's order gets their own ticket. */
export function ticketForGuest(a: { to: string; ticket: TicketFacts; origin: string; bookedBy: string | null }): EmailMessage {
  const t = a.ticket;
  return message(a.to, `Your ticket: ${t.event}`, {
    preheader: `${when(t.startsAt)}. Show the QR code at the door.`,
    unit: t.host,
    status: { tone: "success", label: "Ticket confirmed" },
    heading: `${first(t.attendee)}, you are going to ${t.event}.`,
    paragraphs: [`A ticket was booked for you${a.bookedBy ? ` by ${first(a.bookedBy)}` : ""}. Show the QR code at the door: it works once.`],
    tickets: [ticketCard(t, a.origin)],
    footnote: `Keep the ticket link private: anyone with it can use the ticket. ${HELP}`,
    reason: REASON.ticket,
  });
}

/** EVT-009: a ticket passed on. The old link stopped working. */
export function ticketPassedOn(a: { to: string; ticket: TicketFacts; origin: string }): EmailMessage {
  const t = a.ticket;
  return message(a.to, `A ticket for you: ${t.event}`, {
    preheader: `A ${t.ticketType} ticket was passed on to you.`,
    unit: t.host,
    status: { tone: "success", label: "Ticket transferred to you" },
    heading: `${first(t.attendee)}, a ticket is yours.`,
    paragraphs: [`A ${t.ticketType} ticket for ${t.event} was passed on to you. It is now in your name, with a new QR code.`],
    tickets: [ticketCard(t, a.origin)],
    footnote: `Keep the ticket link private: anyone with it can use the ticket. ${HELP}`,
    reason: REASON.ticket,
  });
}

/** The day before the event, to every ticket holder. Links to the account, so earlier ticket links keep working. */
export function eventReminder(a: { to: string; name: string; host: string; event: string; startsAt: Date; place: string | null; tickets: number; accountUrl: string }): EmailMessage {
  return message(a.to, `Tomorrow: ${a.event}`, {
    preheader: `${when(a.startsAt)}${a.place ? `, ${a.place}` : ""}. Have your QR code ready.`,
    unit: a.host,
    status: { tone: "info", label: "Tomorrow" },
    heading: `See you tomorrow, ${first(a.name)}.`,
    paragraphs: [
      `${a.event} is tomorrow, ${when(a.startsAt)}.`,
      `Have your ${a.tickets > 1 ? `${a.tickets} tickets` : "ticket"} ready: open the ticket email we sent you, or sign in to your account with this email address.`,
    ],
    facts: [["When", when(a.startsAt)], ...(a.place ? [["Where", a.place] as [string, string]] : [])],
    cta: { label: "Open my tickets", href: a.accountUrl },
    footnote: `Turn your screen brightness up at the door, and arrive a little early. ${HELP}`,
    reason: REASON.ticket,
  });
}

export type VendorMailFacts = { to: string; name: string; host: string; reference: string; business: string; event: string; startsAt: Date; space: string | null; fee: string | null; payBy: Date | null; note: string | null };

export function vendorApproved(a: VendorMailFacts & { payUrl: string }): EmailMessage {
  return message(a.to, `Your vendor space is approved (${a.reference})`, {
    preheader: `Pay ${a.fee ?? "the fee"} to keep your space at ${a.event}.`,
    unit: a.host,
    status: { tone: "warning", label: "Approved, payment due" },
    heading: `Good news, ${first(a.name)}.`,
    paragraphs: [`${a.business} is approved to sell at ${a.event}${a.space ? `, in space ${a.space}` : ""}. Pay the fee to keep the space.`],
    notice: { tone: "warning", text: a.payBy ? `Pay by ${formatDate(a.payBy)} at ${formatTime(a.payBy)}. After that the space goes to the next vendor.` : "Pay within 72 hours. After that the space goes to the next vendor." },
    items: a.fee ? { lines: [{ label: `Vendor space${a.space ? ` ${a.space}` : ""}`, detail: a.event, amount: a.fee }], totals: [["To pay", a.fee]] } : undefined,
    facts: [["Reference", a.reference], ["Event", `${a.event}, ${formatDate(a.startsAt)}`]],
    cta: { label: a.fee ? `Pay ${a.fee}` : "Pay for my space", href: a.payUrl },
    footnote: `If you pay by bank transfer, upload your receipt on the same page. ${HELP}`,
    reason: REASON.application,
  });
}

export function vendorConfirmed(a: VendorMailFacts): EmailMessage {
  return message(a.to, `Your vendor space is confirmed (${a.reference})`, {
    preheader: `${a.business} is confirmed for ${a.event}.`,
    unit: a.host,
    status: { tone: "success", label: "Confirmed" },
    heading: `You are confirmed, ${first(a.name)}.`,
    paragraphs: [`${a.business} is confirmed to sell at ${a.event}${a.space ? `, in space ${a.space}` : ""}. We will send set-up times before the day.`],
    facts: [["Reference", a.reference], ["Event", `${a.event}, ${formatDate(a.startsAt)}`], ...(a.space ? [["Space", a.space] as [string, string]] : [])],
    footnote: HELP,
    reason: REASON.application,
  });
}

export function vendorSpaceAssigned(a: VendorMailFacts): EmailMessage {
  return message(a.to, `Your vendor space: ${a.space ?? a.reference}`, {
    preheader: `${a.business} is in space ${a.space ?? ""} at ${a.event}.`,
    unit: a.host,
    status: { tone: "success", label: "Space assigned" },
    heading: `Your space is ready, ${first(a.name)}.`,
    paragraphs: [`${a.business} is in space ${a.space ?? "to be confirmed"} at ${a.event} on ${formatDate(a.startsAt)}. We will send set-up times before the day.`],
    facts: [["Reference", a.reference], ...(a.space ? [["Space", a.space] as [string, string]] : [])],
    footnote: HELP,
    reason: REASON.application,
  });
}

export function vendorDeclined(a: VendorMailFacts): EmailMessage {
  return message(a.to, `An update on your vendor application (${a.reference})`, {
    preheader: "Thank you for applying.",
    unit: a.host,
    status: { tone: "neutral", label: "Not this time" },
    heading: `Thank you for applying, ${first(a.name)}.`,
    paragraphs: [`We are not able to offer ${a.business} a space at ${a.event} this time. We would be glad to see you apply for a future event.`],
    facts: [["Reference", a.reference]],
    reason: REASON.application,
  });
}

export function vendorReleased(a: VendorMailFacts): EmailMessage {
  return message(a.to, `Your vendor space was released (${a.reference})`, {
    preheader: `The space held for ${a.business} was released.`,
    unit: a.host,
    status: { tone: "neutral", label: "Released" },
    heading: "Your vendor space was released.",
    paragraphs: [`The space held for ${a.business} at ${a.event} was released.${a.note ? ` ${a.note}` : ""}`],
    facts: [["Reference", a.reference]],
    footnote: "Think this is a mistake? Reply to this email and we will look into it.",
    reason: REASON.application,
  });
}
